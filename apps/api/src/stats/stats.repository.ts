import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../db/db.tokens.js';

/** One row per date. Sums are NUMERIC strings; the goal is null before the first goal. */
export interface DailyStatsRow {
  date: string;
  entries: number;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  goalCalories: number | null;
  goalProtein: number | null;
  goalCarbs: number | null;
  goalFat: number | null;
}

/** Daily totals for statistics. Scoped to one user (spec §9). */
@Injectable()
export class StatsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /**
   * Every date from `from` to `to` with that day's sums and goal, in one query (spec §6.6):
   * `generate_series` for the dates, a LEFT JOIN on per-day sums, and a LATERAL lookup of the
   * latest goal effective on or before each date.
   */
  async daily(userId: string, from: string, to: string): Promise<DailyStatsRow[]> {
    const result = await this.db.execute<{
      date: string;
      entries: string;
      calories: string;
      protein: string;
      carbs: string;
      fat: string;
      goal_calories: number | null;
      goal_protein: number | null;
      goal_carbs: number | null;
      goal_fat: number | null;
    }>(sql`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
             coalesce(s.entries, 0) AS entries,
             coalesce(s.calories, 0) AS calories,
             coalesce(s.protein, 0) AS protein,
             coalesce(s.carbs, 0) AS carbs,
             coalesce(s.fat, 0) AS fat,
             g.calories AS goal_calories,
             g.protein AS goal_protein,
             g.carbs AS goal_carbs,
             g.fat AS goal_fat
      FROM generate_series(${from}::date, ${to}::date, interval '1 day') AS d(day)
      LEFT JOIN (
        SELECT log_date,
               count(*) AS entries,
               sum(calories) AS calories,
               sum(protein) AS protein,
               sum(carbs) AS carbs,
               sum(fat) AS fat
        FROM food_entries
        WHERE user_id = ${userId} AND log_date BETWEEN ${from}::date AND ${to}::date
        GROUP BY log_date
      ) s ON s.log_date = d.day::date
      LEFT JOIN LATERAL (
        SELECT calories, protein, carbs, fat
        FROM goals
        WHERE user_id = ${userId} AND effective_from <= d.day::date
        ORDER BY effective_from DESC
        LIMIT 1
      ) g ON true
      ORDER BY d.day
    `);
    return result.rows.map((r) => ({
      date: r.date,
      entries: Number(r.entries),
      calories: String(r.calories),
      protein: String(r.protein),
      carbs: String(r.carbs),
      fat: String(r.fat),
      goalCalories: r.goal_calories,
      goalProtein: r.goal_protein,
      goalCarbs: r.goal_carbs,
      goalFat: r.goal_fat,
    }));
  }
}
