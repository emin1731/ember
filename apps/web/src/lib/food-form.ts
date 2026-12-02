import {
  caloriesFromMacros,
  foodRequestSchema,
  LIMITS,
  roundHalfUp,
  type BaseUnit,
  type FoodRequest,
  type FoodResponse,
} from '@ember/shared';
import { z } from 'zod';

/** The food form edits text; numbers are parsed on submit so half-typed values never jump around. */
export interface FoodFormValues {
  name: string;
  note: string;
  baseUnit: BaseUnit;
  calories100: string;
  protein100: string;
  carbs100: string;
  fat100: string;
  pieceSize: string;
  pieceLabel: string;
  /** "base" means the food's base unit (g or ml). */
  defaultUnit: 'base' | 'piece';
}

const DECIMAL = /^(\d+([.,]\d*)?|[.,]\d+)$/;

/** "12,5" and "12.5" → 12.5; "" → null; anything else → NaN (shown as "Enter a number"). */
export function parseDecimal(value: string): number | null {
  const text = value.trim();
  if (text === '') return null;
  return DECIMAL.test(text) ? Number(text.replace(',', '.')) : Number.NaN;
}

/** Form text → the shared food request, validated by the same schema as the API. */
export const foodFormSchema = z
  .object({
    name: z.string(),
    note: z.string(),
    baseUnit: z.enum(['g', 'ml']),
    calories100: z.string(),
    protein100: z.string(),
    carbs100: z.string(),
    fat100: z.string(),
    pieceSize: z.string(),
    pieceLabel: z.string(),
    defaultUnit: z.enum(['base', 'piece']),
  })
  .transform((v, ctx): FoodRequest => {
    // Validate with the API's own schema; its issues keep the form's field names as paths.
    const result = foodRequestSchema.safeParse({
      kind: 'FOOD',
      name: v.name,
      note: v.note.trim() || null,
      baseUnit: v.baseUnit,
      calories100: parseDecimal(v.calories100),
      protein100: parseDecimal(v.protein100),
      carbs100: parseDecimal(v.carbs100),
      fat100: parseDecimal(v.fat100),
      pieceSize: parseDecimal(v.pieceSize),
      pieceLabel: v.pieceLabel.trim() || null,
      defaultUnit: v.defaultUnit === 'piece' ? 'piece' : v.baseUnit,
    });
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
    }
    return z.NEVER;
  });

const text = (value: number | null) => (value === null ? '' : String(value));

export function emptyFoodForm(name = ''): FoodFormValues {
  return {
    name,
    note: '',
    baseUnit: 'g',
    calories100: '',
    protein100: '',
    carbs100: '',
    fat100: '',
    pieceSize: '',
    pieceLabel: '',
    defaultUnit: 'base',
  };
}

export function foodToForm(food: FoodResponse): FoodFormValues {
  return {
    name: food.name,
    note: food.note ?? '',
    baseUnit: food.baseUnit,
    calories100: text(food.calories100),
    protein100: text(food.protein100),
    carbs100: text(food.carbs100),
    fat100: text(food.fat100),
    pieceSize: text(food.pieceSize),
    pieceLabel: food.pieceLabel ?? '',
    defaultUnit: food.defaultUnit === 'piece' ? 'piece' : 'base',
  };
}

export interface CaloriesCheck {
  /** Whole kcal from 4/4/9, or null until all three macros are numbers. */
  fromMacros: number | null;
  /** Entered calories differ from the macros by more than 15% (spec §3.2). */
  mismatch: boolean;
}

export function checkCalories(
  calories: string,
  protein: string,
  carbs: string,
  fat: string,
): CaloriesCheck {
  const [p, c, f] = [parseDecimal(protein), parseDecimal(carbs), parseDecimal(fat)];
  if (p === null || c === null || f === null || [p, c, f].some(Number.isNaN)) {
    return { fromMacros: null, mismatch: false };
  }
  const fromMacros = caloriesFromMacros(p, c, f).toNumber();
  const entered = parseDecimal(calories);
  const mismatch =
    entered !== null &&
    !Number.isNaN(entered) &&
    Math.abs(entered - fromMacros) >
      LIMITS.food.caloriesMismatchWarnRatio * Math.max(entered, fromMacros);
  return { fromMacros: roundHalfUp(fromMacros, 0), mismatch };
}
