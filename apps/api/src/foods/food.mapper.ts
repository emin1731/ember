import {
  roundHalfUp,
  toPrecise,
  toStored,
  type FoodRequest,
  type FoodResponse,
  type ImportedFood,
  type RecipeComputation,
  type RecipeDetailResponse,
  type RecipeRequest,
} from '@ember/shared';
import type { FoodRow, FoodValues, IngredientRow } from './foods.repository.js';

const toNumber = (value: string | null): number | null => (value === null ? null : Number(value));
const toNumeric = (value: number | null): string | null => (value === null ? null : String(value));

/**
 * A food or recipe for lists and forms. For recipes, the per-100 fields carry the computed values
 * per 100 g with 6 decimals, so the web app previews exactly what the API stores when logging.
 */
export function toFoodResponse(
  row: FoodRow,
  computed: RecipeComputation | null = null,
): FoodResponse {
  const isRecipe = row.kind === 'RECIPE';
  const per100 = isRecipe && computed ? toPrecise(computed.per100) : null;
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    note: row.note,
    baseUnit: row.baseUnit,
    calories100: isRecipe ? (per100?.calories ?? null) : toNumber(row.calories100),
    protein100: isRecipe ? (per100?.protein ?? null) : toNumber(row.protein100),
    carbs100: isRecipe ? (per100?.carbs ?? null) : toNumber(row.carbs100),
    fat100: isRecipe ? (per100?.fat ?? null) : toNumber(row.fat100),
    pieceSize: toNumber(row.pieceSize),
    pieceLabel: row.pieceLabel,
    defaultUnit: row.defaultUnit,
    archived: row.archivedAt !== null,
    recipe: isRecipe
      ? {
          servings: Number(row.servings),
          servingSize: computed ? roundHalfUp(computed.servingSize, 6) : null,
          cookedWeightG: computed ? roundHalfUp(computed.cookedWeightG, 2) : null,
          cookedWeightAuto: row.cookedWeightG === null,
        }
      : null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** A food (kind FOOD) in the import/export shape. */
export function toImportedFood(row: FoodRow): ImportedFood {
  return {
    name: row.name,
    note: row.note,
    baseUnit: row.baseUnit,
    calories100: Number(row.calories100),
    protein100: Number(row.protein100),
    carbs100: Number(row.carbs100),
    fat100: Number(row.fat100),
    pieceSize: toNumber(row.pieceSize),
    pieceLabel: row.pieceLabel,
    defaultUnit: row.defaultUnit as ImportedFood['defaultUnit'],
  };
}

export function toRecipeDetail(
  row: FoodRow,
  ingredients: IngredientRow[],
  computed: RecipeComputation | null,
): RecipeDetailResponse {
  return {
    ...toFoodResponse(row, computed),
    cookedWeightInput: toNumber(row.cookedWeightG),
    ingredients: ingredients.map((i) => ({
      foodId: i.foodId,
      name: i.food.name,
      archived: i.food.archivedAt !== null,
      quantity: Number(i.quantity),
      unit: i.unit,
      baseUnit: i.food.baseUnit,
      pieceSize: toNumber(i.food.pieceSize),
      pieceLabel: i.food.pieceLabel,
      per100: {
        calories: Number(i.food.calories100),
        protein: Number(i.food.protein100),
        carbs: Number(i.food.carbs100),
        fat: Number(i.food.fat100),
      },
    })),
    computed: computed && {
      cookedWeightG: roundHalfUp(computed.cookedWeightG, 2),
      cookedWeightAuto: computed.cookedWeightAuto,
      servingSize: roundHalfUp(computed.servingSize, 6),
      per100: toPrecise(computed.per100),
      perServing: toStored(computed.perServing),
      total: toStored(computed.total),
    },
  };
}

export function foodValues(food: FoodRequest): FoodValues {
  return {
    kind: 'FOOD',
    name: food.name,
    note: food.note,
    baseUnit: food.baseUnit,
    calories100: toNumeric(food.calories100),
    protein100: toNumeric(food.protein100),
    carbs100: toNumeric(food.carbs100),
    fat100: toNumeric(food.fat100),
    pieceSize: toNumeric(food.pieceSize),
    pieceLabel: food.pieceLabel,
    defaultUnit: food.defaultUnit,
    cookedWeightG: null,
    servings: null,
  };
}

/** Recipes have no per-100 or piece columns of their own; their base unit is grams. */
export function recipeValues(recipe: RecipeRequest): FoodValues {
  return {
    kind: 'RECIPE',
    name: recipe.name,
    note: recipe.note,
    baseUnit: 'g',
    calories100: null,
    protein100: null,
    carbs100: null,
    fat100: null,
    pieceSize: null,
    pieceLabel: null,
    defaultUnit: recipe.defaultUnit,
    cookedWeightG: toNumeric(recipe.cookedWeightG),
    servings: String(recipe.servings),
  };
}
