import { Injectable } from '@nestjs/common';
import type { MeResponse, UpdateProfileRequest } from '@ember/shared';
import { AuthService, toMe } from '../auth/auth.service.js';
import type { AuthUser, SessionContext } from '../auth/auth.types.js';
import { PasswordService } from '../auth/password.service.js';
import { SessionService } from '../auth/session.service.js';
import { TokenService } from '../auth/token.service.js';
import { problems } from '../common/problems.js';
import { isUniqueViolation } from '../db/db-errors.js';
import { UnitOfWork } from '../db/unit-of-work.js';
import { MailService } from '../mail/mail.service.js';
import { templates } from '../mail/templates.js';
import { UsersRepository, type UserRow } from '../users/users.repository.js';

@Injectable()
export class AccountService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly auth: AuthService,
    private readonly mail: MailService,
    private readonly uow: UnitOfWork,
  ) {}

  async updateProfile(user: AuthUser, patch: UpdateProfileRequest): Promise<MeResponse> {
    return toMe(await this.users.update(user.id, patch));
  }

  /** Keeps the current session, ends all others and voids pending reset links. */
  async changePassword(
    session: SessionContext,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.confirmPassword(session.user.id, currentPassword, 'currentPassword');
    this.passwords.assertPolicy(newPassword, user.email, 'newPassword');
    const passwordHash = await this.passwords.hash(newPassword);

    await this.uow.run(async (tx) => {
      await this.users.update(user.id, { passwordHash }, tx);
      await this.sessions.revokeAllExcept(user.id, session.sessionId, tx);
      await this.tokens.invalidateUnused(user.id, 'RESET_PASSWORD', tx);
    });
  }

  /**
   * Starts an email change: the new address gets a confirmation link, the old one a notice. The
   * email only changes once the link is confirmed. A taken address gets the same response and an
   * "account exists" email, so this cannot be used to find accounts.
   */
  async requestEmailChange(user: AuthUser, newEmail: string, password: string): Promise<void> {
    const row = await this.confirmPassword(user.id, password, 'password');
    if (newEmail === row.email) {
      throw problems.field('newEmail', 'This is already your email address');
    }
    if (await this.users.findByEmail(newEmail)) {
      this.auth.sendAccountExists(newEmail);
      return;
    }

    const token = await this.tokens.issue(row.id, 'CHANGE_EMAIL', newEmail);
    this.mail.sendInBackground({
      to: newEmail,
      ...templates.confirmEmailChange(
        row.displayName,
        newEmail,
        this.mail.link('/confirm-email', { token }),
      ),
    });
    this.mail.sendInBackground({
      to: row.email,
      ...templates.emailChangeRequested(row.displayName, newEmail),
    });
  }

  async confirmEmailChange(token: string): Promise<void> {
    try {
      await this.uow.run(async (tx) => {
        const pending = await this.tokens.consume(token, 'CHANGE_EMAIL', tx);
        // The new address has just been proven, so it counts as verified.
        await this.users.update(
          pending.userId,
          { email: pending.newEmail!, emailVerified: true },
          tx,
        );
      });
    } catch (error) {
      // The address was registered by someone else after the link was sent.
      if (isUniqueViolation(error, 'ux_users_email')) throw problems.invalidToken();
      throw error;
    }
  }

  /** Deletes the user and everything they own; their sessions go with them. */
  async deleteAccount(user: AuthUser, password: string): Promise<void> {
    await this.confirmPassword(user.id, password, 'password');
    await this.users.delete(user.id);
  }

  private async confirmPassword(userId: string, password: string, field: string): Promise<UserRow> {
    const user = await this.users.findById(userId);
    if (!user || !(await this.passwords.verify(user.passwordHash, password))) {
      throw problems.field(field, 'Incorrect password');
    }
    return user;
  }
}
