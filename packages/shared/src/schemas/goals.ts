import '../zod-setup.js';
import { z } from 'zod';
import { LIMITS } from '../limits.js';
import { isoDateSchema } from './entries.js';

const fmt = (n: number) => n.toLocaleString('en-US');

function wholeNumber({ min, max }: { min: number; max: number }) {
  return z
    .number({ error: 'Enter a whole number' })
    .int('Use a whole number')
    .min(min, `Must be at least ${fmt(min)}`)
    .max(max, `Must be at most ${fmt(max)}`);
}

/** Daily goals (spec §3.6). Without `effectiveFrom`, they take effect today (user's timezone). */
export const goalRequestSchema = z.strictObject({
  effectiveFrom: isoDateSchema.optional(),
  calories: wholeNumber(LIMITS.goals.calories),
  protein: wholeNumber(LIMITS.goals.protein),
  carbs: wholeNumber(LIMITS.goals.carbs),
  fat: wholeNumber(LIMITS.goals.fat),
});
export type GoalRequest = z.infer<typeof goalRequestSchema>;

export const goalResponseSchema = z.object({
  id: z.string(),
  effectiveFrom: z.string(),
  calories: z.number().int(),
  protein: z.number().int(),
  carbs: z.number().int(),
  fat: z.number().int(),
});
export type GoalResponse = z.infer<typeof goalResponseSchema>;

export const goalListResponseSchema = z.object({ items: z.array(goalResponseSchema) });
export type GoalListResponse = z.infer<typeof goalListResponseSchema>;

/** `GET /api/goals/current`: the goal in effect on a date, or null before the first goal. */
export const currentGoalResponseSchema = z.object({ goal: goalResponseSchema.nullable() });
export type CurrentGoalResponse = z.infer<typeof currentGoalResponseSchema>;

export const currentGoalQuerySchema = z.strictObject({ date: isoDateSchema.optional() });

/** What the macro goals add up to (4/4/9 kcal per g): a consistency hint for the goal form. */
export function caloriesFromMacroGoals(protein: number, carbs: number, fat: number): number {
  return 4 * protein + 4 * carbs + 9 * fat;
}
