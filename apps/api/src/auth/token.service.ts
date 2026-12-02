import { Injectable } from '@nestjs/common';
import { LIMITS } from '@ember/shared';
import { randomToken, sha256Hex } from '../common/crypto.js';
import { problems } from '../common/problems.js';
import type { DbExecutor } from '../db/db.tokens.js';
import { UnitOfWork } from '../db/unit-of-work.js';
import { TokensRepository, type AuthTokenRow, type AuthTokenType } from './tokens.repository.js';

const TTL_HOURS: Record<AuthTokenType, number> = {
  VERIFY_EMAIL: LIMITS.auth.verifyEmailTokenHours,
  RESET_PASSWORD: LIMITS.auth.resetPasswordTokenHours,
  CHANGE_EMAIL: LIMITS.auth.changeEmailTokenHours,
};

/** Single-use email-link tokens (spec §9). Only the SHA-256 of a token is stored. */
@Injectable()
export class TokenService {
  constructor(
    private readonly tokens: TokensRepository,
    private readonly uow: UnitOfWork,
  ) {}

  /** Issues a new token and invalidates the user's earlier unused tokens of the same type. */
  issue(userId: string, type: AuthTokenType, newEmail: string | null = null): Promise<string> {
    const token = randomToken();
    const expiresAt = new Date(Date.now() + TTL_HOURS[type] * 3_600_000);
    return this.uow.run(async (tx) => {
      await this.tokens.invalidateUnused(userId, type, tx);
      await this.tokens.insert(
        { userId, type, tokenHash: sha256Hex(token), newEmail, expiresAt },
        tx,
      );
      return token;
    });
  }

  /** Looks up a valid token without using it; throws `invalid-token` otherwise. */
  async peek(token: string, type: AuthTokenType): Promise<AuthTokenRow> {
    const row = await this.tokens.findValid(sha256Hex(token), type);
    if (!row) throw problems.invalidToken();
    return row;
  }

  /** Uses up a valid token (exactly once, even under concurrent requests). */
  async consume(token: string, type: AuthTokenType, db?: DbExecutor): Promise<AuthTokenRow> {
    const row = await this.tokens.consume(sha256Hex(token), type, db);
    if (!row) throw problems.invalidToken();
    return row;
  }

  invalidateUnused(userId: string, type: AuthTokenType, db?: DbExecutor): Promise<void> {
    return this.tokens.invalidateUnused(userId, type, db);
  }

  deleteCreatedBefore(cutoff: Date): Promise<number> {
    return this.tokens.deleteCreatedBefore(cutoff);
  }
}
