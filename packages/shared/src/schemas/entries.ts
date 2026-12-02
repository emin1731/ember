import '../zod-setup.js';
import { z } from 'zod';
import { isIsoDate } from '../dates.js';
import { LIMITS } from '../limits.js';
import { baseUnitSchema, decimalSchema, unitSchema } from './foods.js';

export const MEALS = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACKS'] as const;
export const mealSchema = z.enum(MEALS);
export type Meal = z.infer<typeof mealSchema>;

export const MEAL_LABELS: Record<Meal, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
  SNACKS: 'Snacks',
};

export const isoDateSchema = z.string().refine(isIsoDate, 'Enter a valid date (YYYY-MM-DD)');

/** Logged quantity: > 0, up to 3 decimals (⅓ serving = 0.333). */
export const quantitySchema = decimalSchema({
  max: LIMITS.entry.baseAmountMax,
  places: LIMITS.entry.quantityDecimals,
  positive: true,
});

export const entryTypeSchema = z.enum(['FOOD', 'RECIPE', 'QUICK']);
export type EntryType = z.infer<typeof entryTypeSchema>;

export const createEntryRequestSchema = z.strictObject({
  date: isoDateSchema,
  meal: mealSchema,
  foodId: z.uuid('Choose a food'),
  quantity: quantitySchema,
  unit: unitSchema,
});
export type CreateEntryRequest = z.infer<typeof createEntryRequestSchema>;

const quickName = z
  .string()
  .trim()
  .min(1, 'Enter a label')
  .max(LIMITS.quickAdd.labelMaxLength, `Use at most ${LIMITS.quickAdd.labelMaxLength} characters`);
const quickCalories = decimalSchema({ max: LIMITS.quickAdd.caloriesMax });
/** Optional macros of a quick add; blank means 0 (spec §3.4). */
const quickMacro = decimalSchema({ max: LIMITS.quickAdd.macroMax })
  .nullable()
  .optional()
  .transform((v) => v ?? 0);

/** What a quick add records (the quick-add form validates exactly these). */
export const quickEntryFieldsSchema = z.strictObject({
  name: quickName,
  calories: quickCalories,
  protein: quickMacro,
  carbs: quickMacro,
  fat: quickMacro,
});
export type QuickEntryFields = z.output<typeof quickEntryFieldsSchema>;

export const quickEntryRequestSchema = quickEntryFieldsSchema.extend({
  date: isoDateSchema,
  meal: mealSchema,
});
export type QuickEntryRequestInput = z.input<typeof quickEntryRequestSchema>;
export type QuickEntryRequest = z.output<typeof quickEntryRequestSchema>;

/**
 * Edits. Food and recipe entries accept quantity, unit, meal and date; quick entries accept name,
 * calories, macros, meal and date. The API rejects fields the entry's type does not allow.
 */
export const updateEntryRequestSchema = z
  .strictObject({
    date: isoDateSchema.optional(),
    meal: mealSchema.optional(),
    quantity: quantitySchema.optional(),
    unit: unitSchema.optional(),
    name: quickName.optional(),
    calories: quickCalories.optional(),
    protein: decimalSchema({ max: LIMITS.quickAdd.macroMax }).optional(),
    carbs: decimalSchema({ max: LIMITS.quickAdd.macroMax }).optional(),
    fat: decimalSchema({ max: LIMITS.quickAdd.macroMax }).optional(),
  })
  .refine((v) => Object.values(v).some((value) => value !== undefined), {
    message: 'Nothing to update',
  });
export type UpdateEntryRequest = z.infer<typeof updateEntryRequestSchema>;

export const copyEntriesRequestSchema = z
  .strictObject({
    fromDate: isoDateSchema,
    toDate: isoDateSchema,
    /** Copy one meal; without it the whole day is copied into the same meals. */
    fromMeal: mealSchema.optional(),
    /** Defaults to `fromMeal`. */
    toMeal: mealSchema.optional(),
  })
  .refine((v) => !v.toMeal || v.fromMeal, {
    path: ['toMeal'],
    message: 'Choose the meal to copy from',
  });
export type CopyEntriesRequest = z.infer<typeof copyEntriesRequestSchema>;

export const nutrientTotalsSchema = z.object({
  calories: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
});
export type NutrientTotals = z.infer<typeof nutrientTotalsSchema>;

/** What a food or recipe entry copied at logging time; quick entries have none. */
export const entrySnapshotSchema = z.object({
  baseUnit: baseUnitSchema,
  per100: nutrientTotalsSchema,
  pieceSize: z.number().nullable(),
  servingSize: z.number().nullable(),
});
export type EntrySnapshot = z.infer<typeof entrySnapshotSchema>;

export const entryResponseSchema = nutrientTotalsSchema.extend({
  id: z.string(),
  entryType: entryTypeSchema,
  foodId: z.string().nullable(),
  name: z.string(),
  meal: mealSchema,
  date: z.string(),
  position: z.number().int(),
  quantity: z.number().nullable(),
  unit: unitSchema.nullable(),
  pieceLabel: z.string().nullable(),
  baseAmount: z.number().nullable(),
  /** Units the entry can be changed to. */
  units: z.array(unitSchema),
  snapshot: entrySnapshotSchema.nullable(),
});
export type EntryResponse = z.infer<typeof entryResponseSchema>;

export const entryListResponseSchema = z.object({ items: z.array(entryResponseSchema) });
export type EntryListResponse = z.infer<typeof entryListResponseSchema>;

export const goalSnapshotSchema = z.object({
  effectiveFrom: z.string(),
  calories: z.number().int(),
  protein: z.number().int(),
  carbs: z.number().int(),
  fat: z.number().int(),
});
export type GoalSnapshot = z.infer<typeof goalSnapshotSchema>;

export const mealDaySchema = z.object({
  meal: mealSchema,
  entries: z.array(entryResponseSchema),
  totals: nutrientTotalsSchema,
});
export type MealDay = z.infer<typeof mealDaySchema>;

export const dayResponseSchema = z.object({
  date: z.string(),
  meals: z.array(mealDaySchema),
  totals: nutrientTotalsSchema,
  goal: goalSnapshotSchema.nullable(),
});
export type DayResponse = z.infer<typeof dayResponseSchema>;
