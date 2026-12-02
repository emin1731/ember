import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, lte } from 'drizzle-orm';
import { DRIZZLE, type Database, type DbExecutor } from '../db/db.tokens.js';
import { goals } from '../db/schema.js';

export type GoalRow = typeof goals.$inferSelect;
export type GoalValues = Pick<GoalRow, 'effectiveFrom' | 'calories' | 'protein' | 'carbs' | 'fat'>;

/** Date-effective goals. Every method is scoped to one user (spec §9). */
@Injectable()
export class GoalsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /** All records, newest effective date first. */
  list(userId: string): Promise<GoalRow[]> {
    return this.db
      .select()
      .from(goals)
      .where(eq(goals.userId, userId))
      .orderBy(desc(goals.effectiveFrom));
  }

  /** The goal in effect on a date: the latest record effective on or before it (spec §4). */
  async forDate(
    userId: string,
    date: string,
    db: DbExecutor = this.db,
  ): Promise<GoalRow | undefined> {
    const [row] = await db
      .select()
      .from(goals)
      .where(and(eq(goals.userId, userId), lte(goals.effectiveFrom, date)))
      .orderBy(desc(goals.effectiveFrom))
      .limit(1);
    return row;
  }

  /** Creates the record for its effective date, or replaces the one already there. */
  async upsert(userId: string, values: GoalValues): Promise<GoalRow> {
    const [row] = await this.db
      .insert(goals)
      .values({ ...values, userId })
      .onConflictDoUpdate({
        target: [goals.userId, goals.effectiveFrom],
        set: {
          calories: values.calories,
          protein: values.protein,
          carbs: values.carbs,
          fat: values.fat,
        },
      })
      .returning();
    return row!;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(goals)
      .where(and(eq(goals.userId, userId), eq(goals.id, id)))
      .returning({ id: goals.id });
    return rows.length > 0;
  }
}
