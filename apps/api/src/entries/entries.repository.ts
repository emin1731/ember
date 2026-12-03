import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, max, sql } from 'drizzle-orm';
import { DRIZZLE, type Database, type DbExecutor } from '../db/db.tokens.js';
import { foodEntries } from '../db/schema.js';

export type EntryRow = typeof foodEntries.$inferSelect;
export type EntryValues = Omit<
  typeof foodEntries.$inferInsert,
  'id' | 'userId' | 'createdAt' | 'updatedAt'
>;
export type EntryPatch = Partial<EntryValues>;
export type Meal = EntryRow['meal'];

/** Log entries. Every method is scoped to one user (spec §9). */
@Injectable()
export class EntriesRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(userId: string, id: string, db: DbExecutor = this.db) {
    const [row] = await db
      .select()
      .from(foodEntries)
      .where(and(eq(foodEntries.userId, userId), eq(foodEntries.id, id)));
    return row;
  }

  /** Every entry of the user, by date, meal (in day order) and position (account export). */
  listAll(userId: string): Promise<EntryRow[]> {
    return this.db
      .select()
      .from(foodEntries)
      .where(eq(foodEntries.userId, userId))
      .orderBy(
        foodEntries.logDate,
        sql`array_position(ARRAY['BREAKFAST', 'LUNCH', 'DINNER', 'SNACKS']::varchar[], ${foodEntries.meal})`,
        foodEntries.position,
        foodEntries.id,
      );
  }

  /** A day's entries in display order (by position within each meal). */
  listForDay(
    userId: string,
    date: string,
    meal?: Meal,
    db: DbExecutor = this.db,
  ): Promise<EntryRow[]> {
    return db
      .select()
      .from(foodEntries)
      .where(
        and(
          eq(foodEntries.userId, userId),
          eq(foodEntries.logDate, date),
          meal ? eq(foodEntries.meal, meal) : undefined,
        ),
      )
      .orderBy(asc(foodEntries.position), asc(foodEntries.createdAt), asc(foodEntries.id));
  }

  async countForDay(userId: string, date: string, db: DbExecutor = this.db): Promise<number> {
    const [row] = await db
      .select({ total: count() })
      .from(foodEntries)
      .where(and(eq(foodEntries.userId, userId), eq(foodEntries.logDate, date)));
    return row?.total ?? 0;
  }

  /** The highest position in a meal, or -1 when it is empty. */
  async maxPosition(userId: string, date: string, meal: Meal, db: DbExecutor = this.db) {
    const [row] = await db
      .select({ position: max(foodEntries.position) })
      .from(foodEntries)
      .where(
        and(
          eq(foodEntries.userId, userId),
          eq(foodEntries.logDate, date),
          eq(foodEntries.meal, meal),
        ),
      );
    return row?.position ?? -1;
  }

  async insertMany(userId: string, values: EntryValues[], db: DbExecutor = this.db) {
    if (values.length === 0) return [];
    return db
      .insert(foodEntries)
      .values(values.map((v) => ({ ...v, userId })))
      .returning();
  }

  async update(userId: string, id: string, patch: EntryPatch, db: DbExecutor = this.db) {
    const [row] = await db
      .update(foodEntries)
      .set({ ...patch, updatedAt: sql`now()` })
      .where(and(eq(foodEntries.userId, userId), eq(foodEntries.id, id)))
      .returning();
    return row;
  }

  /** Returns false when there was no such entry for this user. */
  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(foodEntries)
      .where(and(eq(foodEntries.userId, userId), eq(foodEntries.id, id)))
      .returning({ id: foodEntries.id });
    return rows.length > 0;
  }
}
