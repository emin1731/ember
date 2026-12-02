import {
  caloriesFromMacroGoals,
  goalRequestSchema,
  type GoalRequest,
  type GoalResponse,
} from '@ember/shared';
import { z } from 'zod';

export interface GoalFormValues {
  effectiveFrom: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

/** "2200" or "2 200" → 2200; "" → null; anything else → NaN (shown as "Enter a whole number"). */
export function parseWhole(value: string): number | null {
  const text = value.replace(/\s/g, '');
  if (text === '') return null;
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

export function goalFormDefaults(today: string, current: GoalResponse | null): GoalFormValues {
  return {
    effectiveFrom: today,
    calories: current ? String(current.calories) : '',
    protein: current ? String(current.protein) : '',
    carbs: current ? String(current.carbs) : '',
    fat: current ? String(current.fat) : '',
  };
}

/** Form text → the goal request, validated by the API's own schema (errors keep field names). */
export const goalFormSchema = z
  .object({
    effectiveFrom: z.string(),
    calories: z.string(),
    protein: z.string(),
    carbs: z.string(),
    fat: z.string(),
  })
  .transform((v, ctx): GoalRequest => {
    const result = goalRequestSchema.safeParse({
      effectiveFrom: v.effectiveFrom,
      calories: parseWhole(v.calories),
      protein: parseWhole(v.protein),
      carbs: parseWhole(v.carbs),
      fat: parseWhole(v.fat),
    });
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
    }
    return z.NEVER;
  });

const MISMATCH_RATIO = 0.1;

export interface MacroHint {
  /** What the macro goals add up to (4/4/9), or null until all three are whole numbers. */
  macroCalories: number | null;
  /** More than 10% away from the calorie goal. */
  mismatch: boolean;
}

/** The consistency hint next to the calorie goal (spec §3.6). */
export function macroHint(
  calories: string,
  protein: string,
  carbs: string,
  fat: string,
): MacroHint {
  const [p, c, f] = [parseWhole(protein), parseWhole(carbs), parseWhole(fat)];
  if (p === null || c === null || f === null || [p, c, f].some(Number.isNaN)) {
    return { macroCalories: null, mismatch: false };
  }
  const macroCalories = caloriesFromMacroGoals(p, c, f);
  const goal = parseWhole(calories);
  const mismatch =
    goal !== null &&
    !Number.isNaN(goal) &&
    goal > 0 &&
    Math.abs(macroCalories - goal) > MISMATCH_RATIO * goal;
  return { macroCalories, mismatch };
}
