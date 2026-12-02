import type { Decimal } from 'decimal.js';

export type BaseUnit = 'g' | 'ml';
export type Unit = 'g' | 'ml' | 'piece' | 'serving';
export type IngredientUnit = 'g' | 'ml' | 'piece';

/** Numbers from the API (numbers), the database (NUMERIC strings) or earlier calculations. */
export type NumberLike = number | string | Decimal;

export interface Nutrients<T = Decimal> {
  calories: T;
  protein: T;
  carbs: T;
  fat: T;
}

/** A food, or an entry's food snapshot. */
export interface FoodNutrition {
  kind: 'FOOD';
  baseUnit: BaseUnit;
  per100: Nutrients<NumberLike>;
  pieceSize?: NumberLike | null;
}

/** A recipe's computed values, or an entry's recipe snapshot. Base unit is always grams. */
export interface RecipeNutrition {
  kind: 'RECIPE';
  per100: Nutrients<NumberLike>;
  servingSize: NumberLike;
}

export type Loggable = FoodNutrition | RecipeNutrition;

export interface RecipeIngredientInput {
  food: FoodNutrition;
  quantity: NumberLike;
  unit: IngredientUnit;
}

export interface RecipeInput {
  ingredients: RecipeIngredientInput[];
  /** A weighed total in grams, or null for automatic (sum of ingredients). */
  cookedWeightG: NumberLike | null;
  servings: NumberLike;
}

export interface RecipeComputation {
  cookedWeightG: Decimal;
  cookedWeightAuto: boolean;
  servingSize: Decimal;
  per100: Nutrients;
  perServing: Nutrients;
  total: Nutrients;
}
