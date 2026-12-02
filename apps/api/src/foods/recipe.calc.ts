import { computeRecipe, type FoodNutrition, type RecipeComputation } from '@ember/shared';
import type { FoodRow, IngredientRow } from './foods.repository.js';

type NutritionColumns = Pick<
  FoodRow,
  'baseUnit' | 'calories100' | 'protein100' | 'carbs100' | 'fat100' | 'pieceSize'
>;

/** A food row in calculator form. */
export function foodNutrition(food: NutritionColumns): FoodNutrition {
  return {
    kind: 'FOOD',
    baseUnit: food.baseUnit,
    per100: {
      calories: food.calories100!,
      protein: food.protein100!,
      carbs: food.carbs100!,
      fat: food.fat100!,
    },
    pieceSize: food.pieceSize,
  };
}

/**
 * A recipe's values from its current ingredient foods (archived ones included), unrounded.
 * Null only for a recipe without ingredients, which the API never creates.
 */
export function computeRecipeRow(
  recipe: FoodRow,
  ingredients: IngredientRow[],
): RecipeComputation | null {
  if (ingredients.length === 0) return null;
  return computeRecipe({
    ingredients: ingredients.map((i) => ({
      food: foodNutrition(i.food),
      quantity: i.quantity,
      unit: i.unit,
    })),
    cookedWeightG: recipe.cookedWeightG,
    servings: recipe.servings!,
  });
}
