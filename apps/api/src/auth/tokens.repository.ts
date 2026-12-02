import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { DRIZZLE, type Database, type DbExecutor } from '../db/db.tokens.js';
import { authTokens } from '../db/schema.js';

export type AuthTokenRow = typeof authTokens.$inferSelect;
export type AuthTokenType = AuthTokenRow['type'];

@Injectable()
export class TokensRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async insert(
    token: Pick<
      typeof authTokens.$inferInsert,
      'userId' | 'type' | 'tokenHash' | 'newEmail' | 'expiresAt'
    >,
    db: DbExecutor = this.db,
  ): Promise<void> {
    await db.insert(authTokens).values(token);
  }

  /** Marks the user's unused tokens of one type as used, so only the newest link works. */
  async invalidateUnused(userId: string, type: AuthTokenType, db: DbExecutor = this.db) {
    await db
      .update(authTokens)
      .set({ usedAt: sql`now()` })
      .where(
        and(eq(authTokens.userId, userId), eq(authTokens.type, type), isNull(authTokens.usedAt)),
      );
  }

  /** An unused, unexpired token, without using it up. */
  async findValid(
    tokenHash: string,
    type: AuthTokenType,
    db: DbExecutor = this.db,
  ): Promise<AuthTokenRow | undefined> {
    const [row] = await db.select().from(authTokens).where(this.validWhere(tokenHash, type));
    return row;
  }

  /** Atomically uses up a valid token. Returns nothing if it was unknown, used or expired. */
  async consume(
    tokenHash: string,
    type: AuthTokenType,
    db: DbExecutor = this.db,
  ): Promise<AuthTokenRow | undefined> {
    const [row] = await db
      .update(authTokens)
      .set({ usedAt: sql`now()` })
      .where(this.validWhere(tokenHash, type))
      .returning();
    return row;
  }

  async deleteCreatedBefore(cutoff: Date, db: DbExecutor = this.db): Promise<number> {
    const rows = await db
      .delete(authTokens)
      .where(lt(authTokens.createdAt, cutoff))
      .returning({ id: authTokens.id });
    return rows.length;
  }

  private validWhere(tokenHash: string, type: AuthTokenType) {
    return and(
      eq(authTokens.tokenHash, tokenHash),
      eq(authTokens.type, type),
      isNull(authTokens.usedAt),
      gt(authTokens.expiresAt, sql`now()`),
    );
  }
}
