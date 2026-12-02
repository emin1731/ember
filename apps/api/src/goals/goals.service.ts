import { Injectable } from '@nestjs/common';
import {
  isDateInBounds,
  todayInTimeZone,
  type CurrentGoalResponse,
  type GoalListResponse,
  type GoalRequest,
  type GoalResponse,
  type GoalSnapshot,
} from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { problems } from '../common/problems.js';
import { GoalsRepository, type GoalRow } from './goals.repository.js';

export function toGoalResponse(row: GoalRow): GoalResponse {
  return {
    id: row.id,
    effectiveFrom: row.effectiveFrom,
    calories: row.calories,
    protein: row.protein,
    carbs: row.carbs,
    fat: row.fat,
  };
}

export function toGoalSnapshot(row: GoalRow): GoalSnapshot {
  const { id: _id, ...snapshot } = toGoalResponse(row);
  return snapshot;
}

@Injectable()
export class GoalsService {
  constructor(private readonly goals: GoalsRepository) {}

  async list(user: AuthUser): Promise<GoalListResponse> {
    return { items: (await this.goals.list(user.id)).map(toGoalResponse) };
  }

  /** The goal in effect on `date` (default today in the user's timezone). */
  async current(user: AuthUser, date?: string): Promise<CurrentGoalResponse> {
    const row = await this.goals.forDate(user.id, date ?? todayInTimeZone(user.timezone));
    return { goal: row ? toGoalResponse(row) : null };
  }

  /**
   * Saves goals effective from a date (default today). Saving for a date that already has a record
   * replaces it; days before the date keep the goal they had (spec §3.6).
   */
  async save(user: AuthUser, request: GoalRequest): Promise<GoalResponse> {
    const effectiveFrom = request.effectiveFrom ?? todayInTimeZone(user.timezone);
    if (!isDateInBounds(effectiveFrom, user.timezone)) {
      throw problems.field(
        'effectiveFrom',
        'Choose a date between 2000-01-01 and one year from today',
      );
    }
    const row = await this.goals.upsert(user.id, {
      effectiveFrom,
      calories: request.calories,
      protein: request.protein,
      carbs: request.carbs,
      fat: request.fat,
    });
    return toGoalResponse(row);
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    if (!(await this.goals.delete(user.id, id))) throw problems.notFound();
  }
}
