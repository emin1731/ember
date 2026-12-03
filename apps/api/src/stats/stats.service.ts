import { Injectable } from '@nestjs/common';
import {
  isDateInBounds,
  LIMITS,
  roundHalfUp,
  type StatsDay,
  type StatsQuery,
  type StatsResponse,
} from '@ember/shared';
import { Decimal } from 'decimal.js';
import type { AuthUser } from '../auth/auth.types.js';
import { problems } from '../common/problems.js';
import { StatsRepository, type DailyStatsRow } from './stats.repository.js';

const KEYS = ['calories', 'protein', 'carbs', 'fat'] as const;
type Sums = Record<(typeof KEYS)[number], Decimal>;

const zero = (): Sums => ({
  calories: new Decimal(0),
  protein: new Decimal(0),
  carbs: new Decimal(0),
  fat: new Decimal(0),
});

/** Average of the summed values over `count` days, 1 decimal; null when there are no days. */
function average(sums: Sums, count: number) {
  if (count === 0) return null;
  const avg = (v: Decimal) => roundHalfUp(v.div(count), 1);
  return {
    calories: avg(sums.calories),
    protein: avg(sums.protein),
    carbs: avg(sums.carbs),
    fat: avg(sums.fat),
  };
}

@Injectable()
export class StatsService {
  constructor(private readonly stats: StatsRepository) {}

  /** Per-day totals and goals plus the summary, with the definitions of spec §3.7. */
  async get(user: AuthUser, { from, to }: StatsQuery): Promise<StatsResponse> {
    for (const [field, date] of [
      ['from', from],
      ['to', to],
    ] as const) {
      if (!isDateInBounds(date, user.timezone)) {
        throw problems.field(field, 'Choose a date between 2000-01-01 and one year from today');
      }
    }

    const rows = await this.stats.daily(user.id, from, to);
    const totals = zero();
    const goalTotals = zero();
    let daysLogged = 0;
    let daysWithGoal = 0;
    let daysWithinGoal = 0;

    for (const row of rows) {
      if (row.entries === 0) continue;
      daysLogged++;
      for (const key of KEYS) totals[key] = totals[key].plus(row[key]);
      if (row.goalCalories === null) continue;
      daysWithGoal++;
      goalTotals.calories = goalTotals.calories.plus(row.goalCalories);
      goalTotals.protein = goalTotals.protein.plus(row.goalProtein!);
      goalTotals.carbs = goalTotals.carbs.plus(row.goalCarbs!);
      goalTotals.fat = goalTotals.fat.plus(row.goalFat!);
      if (isWithinGoal(row.calories, row.goalCalories)) daysWithinGoal++;
    }

    return {
      from,
      to,
      days: rows.map(toDay),
      averages: average(totals, daysLogged),
      averageGoal: average(goalTotals, daysWithGoal),
      daysLogged,
      daysWithGoal,
      daysWithinGoal,
    };
  }
}

/** Within ±10% of the goal, both ends included. */
export function isWithinGoal(calories: Decimal.Value, goal: number): boolean {
  return new Decimal(calories)
    .minus(goal)
    .abs()
    .lte(new Decimal(goal).times(LIMITS.stats.withinGoalRatio));
}

function toDay(row: DailyStatsRow): StatsDay {
  return {
    date: row.date,
    calories: Number(row.calories),
    protein: Number(row.protein),
    carbs: Number(row.carbs),
    fat: Number(row.fat),
    goalCalories: row.goalCalories,
    logged: row.entries > 0,
  };
}
