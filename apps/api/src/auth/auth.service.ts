import { Injectable } from '@nestjs/common';
import type { LoginRequest, MeResponse, RegisterRequest } from '@ember/shared';
import { problems } from '../common/problems.js';
import { isUniqueViolation } from '../db/db-errors.js';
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
  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly mail: MailService,
  ) {}

  /**
   * Registration never reveals whether the email is taken (spec §3.1): the caller always gets the
   * same response, the password is always hashed, and email goes out in the background.
   */
  async register(input: RegisterRequest): Promise<void> {
    this.assertPasswordPolicy(input.password, input.email, 'password');
    const passwordHash = await this.passwords.hash(input.password);

    if (await this.users.findByEmail(input.email)) {
      this.sendAccountExists(input.email);
      return;
    }

    let user: UserRow;
    try {
      user = await this.users.create({
        email: input.email,
        passwordHash,
        displayName: input.displayName,
        timezone: input.timezone,
      });
    } catch (error) {
      // Someone registered the same email between the lookup and the insert.
      if (!isUniqueViolation(error, 'ux_users_email')) throw error;
      this.sendAccountExists(input.email);
      return;
    }
    await this.sendVerification(user);
  }

  /**
   * Checks the credentials and starts a new session. Unknown emails still cost one argon2
   * verification, and both failures give the same generic error (spec §9).
   */
  async login(
    input: LoginRequest,
    previousSessionToken?: string,
  ): Promise<{ me: MeResponse; token: string; expiresAt: Date }> {
    const user = await this.users.findByEmail(input.email);
    const valid = await this.passwords.verify(user?.passwordHash, input.password);
    if (!user || !valid) throw problems.invalidCredentials();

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

  /** Throws a validation problem on `field` when the password breaks the policy. */
  assertPasswordPolicy(password: string, email: string, field: string): void {
    const errors = this.passwords.policyErrors(password, email);
    if (errors.length > 0) {
      throw problems.validation(errors.map((message) => ({ field, message })));
    }
  }

  private async sendVerification(user: UserRow): Promise<void> {
    const token = await this.tokens.issue(user.id, 'VERIFY_EMAIL');
    this.mail.sendInBackground({
      to: user.email,
      ...templates.verifyEmail(user.displayName, this.mail.link('/verify-email', { token })),
    });
  }

  private sendAccountExists(email: string): void {
    this.mail.sendInBackground({
      to: email,
      ...templates.accountExists(this.mail.link('/login'), this.mail.link('/forgot-password')),
    });
  }
}
