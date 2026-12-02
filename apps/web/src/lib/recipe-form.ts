import {
  allowedUnits,
  computeRecipe,
  recipeRequestSchema,
  roundHalfUp,
  toStored,
  type BaseUnit,
  type FoodNutrition,
  type FoodResponse,
  type NutrientTotals,
  type RecipeDetailResponse,
  type RecipeRequest,
} from '@ember/shared';
import { parseDecimal } from './food-form';

export type IngredientUnit = 'g' | 'ml' | 'piece';

/** What the form needs to know about an ingredient food. */
export interface IngredientFood {
  id: string;
  name: string;
  archived: boolean;
  baseUnit: BaseUnit;
  per100: NutrientTotals;
  pieceSize: number | null;
  pieceLabel: string | null;
}

export interface IngredientLine {
  /** Stable React key, independent of the food (a food may appear twice). */
  key: string;
  food: IngredientFood;
  quantity: string;
  unit: IngredientUnit;
}

export interface RecipeFormState {
  name: string;
  note: string;
  servings: string;
  /** False = automatic cooked weight (the sum of the ingredients). */
  weighed: boolean;
  cookedWeight: string;
  defaultUnit: 'serving' | 'g';
  lines: IngredientLine[];
}

let lineCounter = 0;
const lineKey = () => `line-${++lineCounter}`;

export function emptyRecipeForm(): RecipeFormState {
  return {
    name: '',
    note: '',
    servings: '1',
    weighed: false,
    cookedWeight: '',
    defaultUnit: 'serving',
    lines: [],
  };
}

export function ingredientFoodFrom(food: FoodResponse): IngredientFood {
  return {
    id: food.id,
    name: food.name,
    archived: food.archived,
    baseUnit: food.baseUnit,
    per100: {
      calories: food.calories100 ?? 0,
      protein: food.protein100 ?? 0,
      carbs: food.carbs100 ?? 0,
      fat: food.fat100 ?? 0,
    },
    pieceSize: food.pieceSize,
    pieceLabel: food.pieceLabel,
  };
}

/** A new line for a food: 1 piece for foods logged in pieces, otherwise 100 g or ml. */
export function lineFor(food: FoodResponse): IngredientLine {
  const unit: IngredientUnit =
    food.defaultUnit === 'piece' && food.pieceSize !== null ? 'piece' : food.baseUnit;
  return {
    key: lineKey(),
    food: ingredientFoodFrom(food),
    quantity: unit === 'piece' ? '1' : '100',
    unit,
  };
}

export function formFromDetail(detail: RecipeDetailResponse): RecipeFormState {
  return {
    name: detail.name,
    note: detail.note ?? '',
    servings: String(detail.recipe?.servings ?? 1),
    weighed: detail.cookedWeightInput !== null,
    cookedWeight: detail.cookedWeightInput === null ? '' : String(detail.cookedWeightInput),
    defaultUnit: detail.defaultUnit === 'g' ? 'g' : 'serving',
    lines: detail.ingredients.map((i) => ({
      key: lineKey(),
      food: {
        id: i.foodId,
        name: i.name,
        archived: i.archived,
        baseUnit: i.baseUnit,
        per100: i.per100,
        pieceSize: i.pieceSize,
        pieceLabel: i.pieceLabel,
      },
      quantity: String(i.quantity),
      unit: i.unit,
    })),
  };
}

export const nutritionOf = (food: IngredientFood): FoodNutrition => ({
  kind: 'FOOD',
  baseUnit: food.baseUnit,
  per100: food.per100,
  pieceSize: food.pieceSize,
});

export const unitsFor = (food: IngredientFood) =>
  allowedUnits(nutritionOf(food)) as IngredientUnit[];

export type RecipeFormResult =
  { ok: true; request: RecipeRequest } | { ok: false; errors: Record<string, string> };

/** Form state → the recipe request, validated by the API's own schema (errors keyed by path). */
export function toRecipeRequest(state: RecipeFormState): RecipeFormResult {
  const result = recipeRequestSchema.safeParse({
    kind: 'RECIPE',
    name: state.name,
    note: state.note.trim() || null,
    servings: parseDecimal(state.servings),
    cookedWeightG: state.weighed ? parseDecimal(state.cookedWeight) : null,
    defaultUnit: state.defaultUnit,
    ingredients: state.lines.map((line) => ({
      foodId: line.food.id,
      quantity: parseDecimal(line.quantity),
      unit: line.unit,
    })),
  });
  if (result.success) return { ok: true, request: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) errors[issue.path.join('.')] ??= issue.message;
  return { ok: false, errors };
}

export interface RecipePreview {
  cookedWeightG: number;
  servingSize: number;
  per100: NutrientTotals;
  perServing: NutrientTotals;
  total: NutrientTotals;
  /** Calories of each line, by line key; missing while a line's quantity is invalid. */
  lineCalories: Record<string, number>;
}

/** Live totals with the shared calculator, ignoring lines whose quantity isn't a number yet. */
export function previewRecipe(state: RecipeFormState): RecipePreview | null {
  const servings = parseDecimal(state.servings);
  const weight = state.weighed ? parseDecimal(state.cookedWeight) : null;
  const valid = state.lines.flatMap((line) => {
    const quantity = parseDecimal(line.quantity);
    return quantity !== null &&
      !Number.isNaN(quantity) &&
      quantity > 0 &&
      unitsFor(line.food).includes(line.unit)
      ? [{ line, quantity }]
      : [];
  });
  if (valid.length === 0 || servings === null || Number.isNaN(servings) || servings <= 0)
    return null;
  if (state.weighed && (weight === null || Number.isNaN(weight) || weight <= 0)) return null;

  const computed = computeRecipe({
    ingredients: valid.map(({ line, quantity }) => ({
      food: nutritionOf(line.food),
      quantity,
      unit: line.unit,
    })),
    cookedWeightG: weight,
    servings,
  });
  const lineCalories: Record<string, number> = {};
  for (const { line, quantity } of valid) {
    const single = computeRecipe({
      ingredients: [{ food: nutritionOf(line.food), quantity, unit: line.unit }],
      cookedWeightG: null,
      servings: 1,
    });
    lineCalories[line.key] = toStored(single.total).calories;
  }
  return {
    cookedWeightG: roundHalfUp(computed.cookedWeightG, 2),
    servingSize: roundHalfUp(computed.servingSize, 2),
    per100: toStored(computed.per100),
    perServing: toStored(computed.perServing),
    total: toStored(computed.total),
    lineCalories,
  };
}
