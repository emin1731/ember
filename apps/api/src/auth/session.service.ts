import { Injectable } from '@nestjs/common';
import { LIMITS } from '@ember/shared';
import { randomToken, sha256Hex } from '../common/crypto.js';
import type { DbExecutor } from '../db/db.tokens.js';
import type { SessionContext } from './auth.types.js';
import { SessionsRepository } from './sessions.repository.js';

const DAY_MS = 86_400_000;
export const SESSION_LIFETIME_MS = LIMITS.auth.sessionDays * DAY_MS;

export interface AuthenticatedSession {
  context: SessionContext;
  /** Set when the expiry was pushed back; the cookie must be re-sent with the new lifetime. */
  extendedUntil?: Date;
}

/**
 * Server-side sessions (spec §9). The cookie holds a random token; the database stores only its
 * SHA-256. Sessions expire after 30 days without use and are extended at most once a day.
 */
@Injectable()
export class SessionService {
  constructor(private readonly sessions: SessionsRepository) {}

  async create(userId: string, db?: DbExecutor): Promise<{ token: string; expiresAt: Date }> {
    const token = randomToken();
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
    await this.sessions.insert(sha256Hex(token), userId, expiresAt, db);
    return { token, expiresAt };
  }

  async authenticate(token: string): Promise<AuthenticatedSession | undefined> {
    const session = await this.sessions.findValidWithUser(sha256Hex(token));
    if (!session) return undefined;

    const context = { sessionId: session.id, user: session.user };
    const now = Date.now();
    // Extended more than a day ago → push the expiry back to a full 30 days.
    if (session.expiresAt.getTime() - now < SESSION_LIFETIME_MS - DAY_MS) {
      const extendedUntil = new Date(now + SESSION_LIFETIME_MS);
      await this.sessions.extend(session.id, extendedUntil);
      return { context, extendedUntil };
    }
    return { context };
  }

  /** Ends the session belonging to a raw cookie token, if any (used when logging in again). */
  revokeToken(token: string): Promise<void> {
    return this.sessions.delete(sha256Hex(token));
  }

  revoke(sessionId: string, db?: DbExecutor): Promise<void> {
    return this.sessions.delete(sessionId, db);
  }

  revokeAll(userId: string, db?: DbExecutor): Promise<void> {
    return this.sessions.deleteAllForUser(userId, db);
  }

  revokeAllExcept(userId: string, keepSessionId: string, db?: DbExecutor): Promise<void> {
    return this.sessions.deleteAllForUserExcept(userId, keepSessionId, db);
  }

  deleteExpired(): Promise<number> {
    return this.sessions.deleteExpired();
  }
}
