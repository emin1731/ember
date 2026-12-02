import '../zod-setup.js';
import { z } from 'zod';
import { LIMITS } from '../limits.js';
import { quantitySchema } from './entries.js';
import {
  baseUnitSchema,
  decimalSchema,
  foodNameSchema,
  foodRequestSchema,
  foodResponseSchema,
} from './foods.js';

const { recipe: R } = LIMITS;

export const ingredientUnitSchema = z.enum(['g', 'ml', 'piece']);

export const recipeIngredientInputSchema = z.strictObject({
  foodId: z.uuid('Choose a food'),
  quantity: quantitySchema,
  unit: ingredientUnitSchema,
});
export type RecipeIngredientRequest = z.infer<typeof recipeIngredientInputSchema>;

/**
 * A recipe (spec §3.3): 1–50 ingredients (foods only, no nesting), a number of servings and an
 * optional weighed cooked weight (null = automatic, the sum of the ingredient amounts).
 */
export const recipeRequestSchema = z
  .strictObject({
    kind: z.literal('RECIPE'),
    name: foodNameSchema,
    note: z
      .string()
      .trim()
      .max(LIMITS.food.noteMaxLength, `Use at most ${LIMITS.food.noteMaxLength} characters`)
      .nullable()
      .optional(),
    cookedWeightG: decimalSchema({ max: R.cookedWeightMaxG, positive: true }).nullable().optional(),
    servings: decimalSchema({ max: R.servingsMax, positive: true }),
    defaultUnit: z.enum(['serving', 'g']).optional(),
    ingredients: z
      .array(recipeIngredientInputSchema)
      .min(R.ingredientsMin, 'Add at least one ingredient')
      .max(R.ingredientsMax, `Use at most ${R.ingredientsMax} ingredients`),
  })
  .transform((recipe) => ({
    kind: recipe.kind,
    name: recipe.name,
    note: recipe.note || null,
    cookedWeightG: recipe.cookedWeightG ?? null,
    servings: recipe.servings,
    defaultUnit: recipe.defaultUnit ?? ('serving' as const),
    ingredients: recipe.ingredients,
  }));
export type RecipeRequestInput = z.input<typeof recipeRequestSchema>;
export type RecipeRequest = z.output<typeof recipeRequestSchema>;

/** `POST /api/foods` and `PUT /api/foods/:id` take a food or a recipe, told apart by `kind`. */
export const foodOrRecipeRequestSchema = z.discriminatedUnion('kind', [
  foodRequestSchema,
  recipeRequestSchema,
]);
export type FoodOrRecipeRequest = z.output<typeof foodOrRecipeRequestSchema>;

const nutrientsSchema = z.object({
  calories: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
});

export const recipeIngredientResponseSchema = z.object({
  foodId: z.string(),
  name: z.string(),
  archived: z.boolean(),
  quantity: z.number(),
  unit: ingredientUnitSchema,
  baseUnit: baseUnitSchema,
  pieceSize: z.number().nullable(),
  pieceLabel: z.string().nullable(),
  per100: nutrientsSchema,
});
export type RecipeIngredientResponse = z.infer<typeof recipeIngredientResponseSchema>;

export const recipeComputedSchema = z.object({
  cookedWeightG: z.number(),
  cookedWeightAuto: z.boolean(),
  /** 6 decimals, like the per-100 values, so previews match stored entries. */
  servingSize: z.number(),
  per100: nutrientsSchema,
  perServing: nutrientsSchema,
  total: nutrientsSchema,
});
export type RecipeComputed = z.infer<typeof recipeComputedSchema>;

/** `GET /api/foods/:id` for a recipe: the food fields plus ingredients and computed values. */
export const recipeDetailResponseSchema = foodResponseSchema.extend({
  /** The weighed cooked weight as entered; null means automatic. */
  cookedWeightInput: z.number().nullable(),
  ingredients: z.array(recipeIngredientResponseSchema),
  computed: recipeComputedSchema.nullable(),
});
export type RecipeDetailResponse = z.infer<typeof recipeDetailResponseSchema>;
