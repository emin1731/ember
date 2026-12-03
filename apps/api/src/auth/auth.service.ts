import { Injectable, Logger } from '@nestjs/common';
import type { LoginRequest, MeResponse, RegisterRequest, RegisterResponse } from '@ember/shared';
import { problems } from '../common/problems.js';
import { AppConfig } from '../config/app-config.js';
import { isUniqueViolation } from '../db/db-errors.js';
import { UnitOfWork } from '../db/unit-of-work.js';
import { MailService } from '../mail/mail.service.js';
import { templates } from '../mail/templates.js';
import { UsersRepository, type UserRow } from '../users/users.repository.js';
import type { AuthUser } from './auth.types.js';
import { PasswordService } from './password.service.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';

export function toMe(user: AuthUser | UserRow): MeResponse {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    timezone: user.timezone,
    emailVerified: user.emailVerified,
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly mail: MailService,
    private readonly uow: UnitOfWork,
    private readonly config: AppConfig,
  ) {}

  /**
   * Registration never reveals whether the email is taken (spec §3.1): the caller always gets the
   * same response, the password is always hashed, and email goes out in the background. With
   * verification off, the new account is verified at once and no confirmation email is sent.
   */
  async register(input: RegisterRequest): Promise<RegisterResponse> {
    const verificationRequired = this.config.emailVerificationRequired;
    const response = { verificationRequired };
    this.passwords.assertPolicy(input.password, input.email, 'password');
    const passwordHash = await this.passwords.hash(input.password);

    if (await this.users.findByEmail(input.email)) {
      this.sendAccountExists(input.email);
      return response;
    }

    let user: UserRow;
    try {
      user = await this.users.create({
        email: input.email,
        passwordHash,
        displayName: input.displayName,
        timezone: input.timezone,
        emailVerified: !verificationRequired,
      });
    } catch (error) {
      // Someone registered the same email between the lookup and the insert.
      if (!isUniqueViolation(error, 'ux_users_email')) throw error;
      this.sendAccountExists(input.email);
      return response;
    }
    if (verificationRequired) await this.sendVerification(user);
    return response;
  }

  /**
   * Checks the credentials and starts a new session. Unknown emails still cost one argon2
   * verification, and both failures give the same generic error (spec §9).
   */
  async login(
    input: LoginRequest,
    previousSessionToken?: string,
  ): Promise<{ me: MeResponse; token: string; expiresAt: Date }> {
    let user = await this.users.findByEmail(input.email);
    const valid = await this.passwords.verify(user?.passwordHash, input.password);
    if (!user || !valid) throw problems.invalidCredentials();
    // With verification off, accounts made while it was required are let in too.
    if (!user.emailVerified && !this.config.emailVerificationRequired) {
      user = await this.users.update(user.id, { emailVerified: true });
    }

    // Every login gets a fresh session; a session this browser already had is ended.
    if (previousSessionToken) await this.sessions.revokeToken(previousSessionToken);
    const { token, expiresAt } = await this.sessions.create(user.id);
    return { me: toMe(user), token, expiresAt };
  }

  async verifyEmail(token: string): Promise<void> {
    const row = await this.tokens.consume(token, 'VERIFY_EMAIL');
    await this.users.update(row.userId, { emailVerified: true });
  }

  async resendVerification(user: AuthUser): Promise<void> {
    if (user.emailVerified) return;
    const row = await this.users.findById(user.id);
    if (row) await this.sendVerification(row);
  }

  /**
   * Always answers the same way and as quickly whether or not the email exists: the token and the
   * email are created in the background.
   */
  forgotPassword(email: string): void {
    this.sendPasswordReset(email).catch((error: unknown) => {
      this.logger.error({ err: error }, 'Starting a password reset failed');
    });
  }

  /** Sets a new password, marks the email verified (the user proved they own it) and ends all sessions. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const pending = await this.tokens.peek(token, 'RESET_PASSWORD');
    const user = await this.users.findById(pending.userId);
    if (!user) throw problems.invalidToken();
    // Check the policy before using the token up, so the user can try another password.
    this.passwords.assertPolicy(newPassword, user.email, 'newPassword');
    const passwordHash = await this.passwords.hash(newPassword);

    await this.uow.run(async (tx) => {
      await this.tokens.consume(token, 'RESET_PASSWORD', tx);
      await this.users.update(user.id, { passwordHash, emailVerified: true }, tx);
      await this.tokens.invalidateUnused(user.id, 'RESET_PASSWORD', tx);
      await this.sessions.revokeAll(user.id, tx);
    });
  }

  private async sendVerification(user: UserRow): Promise<void> {
    const token = await this.tokens.issue(user.id, 'VERIFY_EMAIL');
    this.mail.sendInBackground({
      to: user.email,
      ...templates.verifyEmail(user.displayName, this.mail.link('/verify-email', { token })),
    });
  }

  private async sendPasswordReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user) return;
    const token = await this.tokens.issue(user.id, 'RESET_PASSWORD');
    await this.mail.send({
      to: user.email,
      ...templates.resetPassword(user.displayName, this.mail.link('/reset-password', { token })),
    });
  }

  /** Tells the owner of `email` that it already has an account (no account changes). */
  sendAccountExists(email: string): void {
    this.mail.sendInBackground({
      to: email,
      ...templates.accountExists(this.mail.link('/login'), this.mail.link('/forgot-password')),
    });
  }
}
