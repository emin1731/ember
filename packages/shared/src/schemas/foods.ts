import '../zod-setup.js';
import { Decimal } from 'decimal.js';
import { z } from 'zod';
import { LIMITS } from '../limits.js';
import { caloriesFromMacros } from '../nutrition/calculator.js';
import { roundHalfUp } from '../rounding.js';

const { food: F } = LIMITS;
const fmt = (n: number) => n.toLocaleString('en-US');

/** A finite number from `min` to `max` with at most `places` decimals (checked without floats). */
export function decimalSchema({
  max,
  places = 2,
  positive = false,
}: {
  max: number;
  places?: number;
  positive?: boolean;
}) {
  const base = z.number({ error: 'Enter a number' });
  return (positive ? base.positive('Must be more than 0') : base.min(0, 'Must be 0 or more'))
    .max(max, `Must be at most ${fmt(max)}`)
    .refine((v) => new Decimal(v).decimalPlaces() <= places, {
      message: places === 0 ? 'Use a whole number' : `Use at most ${places} decimals`,
    });
}

export const foodNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name')
  .max(F.nameMaxLength, `Use at most ${F.nameMaxLength} characters`);

const noteSchema = z
  .string()
  .trim()
  .max(F.noteMaxLength, `Use at most ${F.noteMaxLength} characters`)
  .nullable()
  .optional();

export const baseUnitSchema = z.enum(['g', 'ml']);
export const kindSchema = z.enum(['FOOD', 'RECIPE']);
export const unitSchema = z.enum(['g', 'ml', 'piece', 'serving']);

const macro = decimalSchema({ max: F.macroPer100MaxMl });

const foodRequestFields = z.strictObject({
  kind: z.literal('FOOD'),
  name: foodNameSchema,
  note: noteSchema,
  baseUnit: baseUnitSchema,
  /** Leave empty (null) to fill it in from the macros. */
  calories100: decimalSchema({ max: F.caloriesPer100Max }).nullable().optional(),
  protein100: macro,
  carbs100: macro,
  fat100: macro,
  pieceSize: decimalSchema({ max: F.pieceSizeMax, positive: true }).nullable().optional(),
  pieceLabel: z
    .string()
    .trim()
    .max(F.pieceLabelMaxLength, `Use at most ${F.pieceLabelMaxLength} characters`)
    .nullable()
    .optional(),
  /** Defaults to the base unit. */
  defaultUnit: z.enum(['g', 'ml', 'piece']).optional(),
});

/**
 * A food as sent by the food form, the API and (per item) the import file. Rules from spec §3.2 and
 * §4.1. The output is normalized: empty texts are null, missing calories come from the macros and
 * the default unit falls back to the base unit.
 */
export const foodRequestSchema = foodRequestFields
  .superRefine((food, ctx) => {
    const macros = [food.protein100, food.carbs100, food.fat100];
    if (food.baseUnit === 'g') {
      for (const key of ['protein100', 'carbs100', 'fat100'] as const) {
        if (food[key] > F.macroPer100MaxG) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `Must be at most ${F.macroPer100MaxG} g per 100 g`,
          });
        }
      }
      const sum = macros.reduce((acc, v) => acc.plus(v), new Decimal(0));
      if (sum.gt(F.macroSumPer100GMax)) {
        ctx.addIssue({
          code: 'custom',
          path: ['macros'],
          message: 'Protein, carbs and fat add up to more than 100 g per 100 g',
        });
      }
    }

    const hasPiece = food.pieceSize != null;
    if (food.pieceLabel && !hasPiece) {
      ctx.addIssue({ code: 'custom', path: ['pieceSize'], message: 'Enter the size of one piece' });
    }
    if (food.defaultUnit === 'piece' && !hasPiece) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultUnit'],
        message: 'Add a piece size to log in pieces',
      });
    } else if (
      food.defaultUnit &&
      food.defaultUnit !== 'piece' &&
      food.defaultUnit !== food.baseUnit
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultUnit'],
        message: `Log this food in ${food.baseUnit} or pieces`,
      });
    }

    if (food.calories100 == null) {
      const fromMacros = caloriesFromMacros(food.protein100, food.carbs100, food.fat100);
      if (fromMacros.gt(F.caloriesPer100Max)) {
        ctx.addIssue({
          code: 'custom',
          path: ['calories100'],
          message: 'Enter the calories; the macros add up to more than 1,000 kcal',
        });
      }
    }
  })
  .transform((food) => ({
    kind: food.kind,
    name: food.name,
    note: food.note || null,
    baseUnit: food.baseUnit,
    calories100:
      food.calories100 ??
      roundHalfUp(caloriesFromMacros(food.protein100, food.carbs100, food.fat100), 2),
    protein100: food.protein100,
    carbs100: food.carbs100,
    fat100: food.fat100,
    pieceSize: food.pieceSize ?? null,
    pieceLabel: food.pieceSize != null ? food.pieceLabel || null : null,
    defaultUnit: food.defaultUnit ?? food.baseUnit,
  }));

export type FoodRequestInput = z.input<typeof foodRequestSchema>;
export type FoodRequest = z.output<typeof foodRequestSchema>;

export const foodResponseSchema = z.object({
  id: z.uuid(),
  kind: kindSchema,
  name: z.string(),
  note: z.string().nullable(),
  baseUnit: baseUnitSchema,
  /** Per 100 of the base unit. Recipes: computed per 100 g (6 decimals); null without ingredients. */
  calories100: z.number().nullable(),
  protein100: z.number().nullable(),
  carbs100: z.number().nullable(),
  fat100: z.number().nullable(),
  pieceSize: z.number().nullable(),
  pieceLabel: z.string().nullable(),
  defaultUnit: unitSchema,
  archived: z.boolean(),
  /** Recipes only: how a serving is defined. */
  recipe: z
    .object({
      servings: z.number(),
      /** Grams per serving; null only for a recipe without ingredients. */
      servingSize: z.number().nullable(),
      cookedWeightG: z.number().nullable(),
      cookedWeightAuto: z.boolean(),
    })
    .nullable(),
  lastUsedAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type FoodResponse = z.infer<typeof foodResponseSchema>;

/** `GET /api/foods` query string. Values arrive as strings. */
export const foodListQuerySchema = z.strictObject({
  q: z
    .string()
    .trim()
    .max(F.nameMaxLength)
    .optional()
    .transform((q) => q || undefined),
  kind: kindSchema.optional(),
  archived: z.stringbool().default(false),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce
    .number()
    .int()
    .min(1)
    .max(LIMITS.pagination.maxSize)
    .default(LIMITS.pagination.defaultSize),
});
export type FoodListQuery = z.output<typeof foodListQuerySchema>;

export const foodListResponseSchema = z.object({
  items: z.array(foodResponseSchema),
  page: z.number().int(),
  size: z.number().int(),
  total: z.number().int(),
});
export type FoodListResponse = z.infer<typeof foodListResponseSchema>;

/** `GET /api/foods/recent` query string. */
export const foodRecentQuerySchema = z.strictObject({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(LIMITS.recent.maxLimit)
    .default(LIMITS.recent.defaultLimit),
});
export type FoodRecentQuery = z.output<typeof foodRecentQuerySchema>;

export const foodRecentResponseSchema = z.object({ items: z.array(foodResponseSchema) });
export type FoodRecentResponse = z.infer<typeof foodRecentResponseSchema>;
