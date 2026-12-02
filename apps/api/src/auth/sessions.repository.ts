import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lt, ne, sql } from 'drizzle-orm';
import { DRIZZLE, type Database, type DbExecutor } from '../db/db.tokens.js';
import { sessions, users } from '../db/schema.js';
import type { AuthUser } from './auth.types.js';

export interface SessionWithUser {
  id: string;
  expiresAt: Date;
  user: AuthUser;
}

@Injectable()
export class SessionsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async insert(id: string, userId: string, expiresAt: Date, db: DbExecutor = this.db) {
    await db.insert(sessions).values({ id, userId, expiresAt });
  }

  /** The session and its user, if the session exists and has not expired. */
  async findValidWithUser(id: string): Promise<SessionWithUser | undefined> {
    const [row] = await this.db
      .select({
        id: sessions.id,
        expiresAt: sessions.expiresAt,
        user: {
          id: users.id,
          email: users.email,
          displayName: users.displayName,
          timezone: users.timezone,
          emailVerified: users.emailVerified,
        },
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, sql`now()`)));
    return row;
  }

  async extend(id: string, expiresAt: Date): Promise<void> {
    await this.db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
  }

  async delete(id: string, db: DbExecutor = this.db): Promise<void> {
    await db.delete(sessions).where(eq(sessions.id, id));
  }

  async deleteAllForUser(userId: string, db: DbExecutor = this.db): Promise<void> {
    await db.delete(sessions).where(eq(sessions.userId, userId));
  }

  async deleteAllForUserExcept(userId: string, keepId: string, db: DbExecutor = this.db) {
    await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, keepId)));
  }

  async deleteExpired(db: DbExecutor = this.db): Promise<number> {
    const rows = await db
      .delete(sessions)
      .where(lt(sessions.expiresAt, sql`now()`))
      .returning({ id: sessions.id });
    return rows.length;
  }
}
