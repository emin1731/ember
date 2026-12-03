import { Inject, Injectable } from '@nestjs/common';
import { and, eq, lt, sql } from 'drizzle-orm';
import { DRIZZLE, type Database, type DbExecutor } from '../db/db.tokens.js';
import { users } from '../db/schema.js';

export type UserRow = typeof users.$inferSelect;
export type NewUser = Pick<
  typeof users.$inferInsert,
  'email' | 'passwordHash' | 'displayName' | 'timezone' | 'emailVerified'
>;
export type UserPatch = Partial<
  Pick<UserRow, 'email' | 'passwordHash' | 'displayName' | 'timezone' | 'emailVerified'>
>;

/** Accounts. Every lookup is by the user's own id, or by email for login and registration. */
@Injectable()
export class UsersRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(id: string, db: DbExecutor = this.db): Promise<UserRow | undefined> {
    const [row] = await db.select().from(users).where(eq(users.id, id));
    return row;
  }

  /** `email` must already be normalized (trimmed, lowercased). */
  async findByEmail(email: string, db: DbExecutor = this.db): Promise<UserRow | undefined> {
    const [row] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`);
    return row;
  }

  async create(user: NewUser, db: DbExecutor = this.db): Promise<UserRow> {
    const [row] = await db.insert(users).values(user).returning();
    return row!;
  }

  async update(id: string, patch: UserPatch, db: DbExecutor = this.db): Promise<UserRow> {
    const [row] = await db
      .update(users)
      .set({ ...patch, updatedAt: sql`now()` })
      .where(eq(users.id, id))
      .returning();
    return row!;
  }

  /** Deletes the account; everything the user owns goes with it (ON DELETE CASCADE). */
  async delete(id: string, db: DbExecutor = this.db): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  async deleteUnverifiedCreatedBefore(cutoff: Date, db: DbExecutor = this.db): Promise<number> {
    const rows = await db
      .delete(users)
      .where(and(eq(users.emailVerified, false), lt(users.createdAt, cutoff)))
      .returning({ id: users.id });
    return rows.length;
  }
}
