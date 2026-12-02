import { describe, expect, it } from 'vitest';
import { roundHalfUp } from '../rounding.js';
import vectors from './test-vectors.json' with { type: 'json' };
import {
  allowedUnits,
  baseAmount,
  caloriesFromMacros,
  computeRecipe,
  nutrientsFor,
  toStored,
  UnitNotAllowedError,
} from './calculator.js';
import type { FoodNutrition, IngredientUnit, Unit } from './types.js';

const foods = vectors.foods as Record<string, FoodNutrition>;

describe('logged quantities (test vectors)', () => {
  for (const v of vectors.logged) {
    it(v.name, () => {
      const food = foods[v.food]!;
      expect(baseAmount(food, v.quantity, v.unit as Unit).toNumber()).toBe(v.baseAmount);
      expect(toStored(nutrientsFor(food, v.quantity, v.unit as Unit))).toEqual(v.expected);
    });
  }

  it('gives exactly 171.6 kcal for 2 × 60 g eggs at 143 kcal/100 g (not 171.59999…)', () => {
    expect(nutrientsFor(foods.egg!, 2, 'piece').calories.toString()).toBe('171.6');
  });

  it('accepts NUMERIC strings from the database', () => {
    const fromDb: FoodNutrition = {
      kind: 'FOOD',
      baseUnit: 'g',
      per100: { calories: '143.00', protein: '12.60', carbs: '0.70', fat: '9.50' },
      pieceSize: '60.00',
    };
    expect(toStored(nutrientsFor(fromDb, '2.000', 'piece')).calories).toBe(171.6);
  });
});

describe('units', () => {
  it('lists the units each item allows', () => {
    expect(allowedUnits(foods.egg!)).toEqual(['g', 'piece']);
    expect(allowedUnits(foods.milk!)).toEqual(['ml']);
    expect(allowedUnits(foods.cola!)).toEqual(['ml', 'piece']);
    expect(allowedUnits({ kind: 'RECIPE', per100: foods.egg!.per100, servingSize: 100 })).toEqual([
      'g',
      'serving',
    ]);
  });

  for (const v of vectors.notAllowed) {
    it(`rejects ${v.name}`, () => {
      expect(() => baseAmount(foods[v.food]!, 1, v.unit as Unit)).toThrow(UnitNotAllowedError);
    });
  }

  it('rejects zero and negative quantities', () => {
    expect(() => baseAmount(foods.egg!, 0, 'g')).toThrow(RangeError);
    expect(() => baseAmount(foods.egg!, -1, 'g')).toThrow(RangeError);
  });
});

describe('recipes (test vectors)', () => {
  for (const v of vectors.recipes) {
    it(v.name, () => {
      const recipe = computeRecipe({
        ingredients: v.ingredients.map((i) => ({
          food: foods[i.food]!,
          quantity: i.quantity,
          unit: i.unit as IngredientUnit,
        })),
        cookedWeightG: v.cookedWeightG,
        servings: v.servings,
      });

      expect(recipe.cookedWeightG.toNumber()).toBe(v.expected.cookedWeightG);
      expect(recipe.cookedWeightAuto).toBe(v.expected.cookedWeightAuto);
      expect(recipe.servingSize.toNumber()).toBe(v.expected.servingSize);
      expect(toStored(recipe.total)).toEqual(v.expected.total);
      expect(toStored(recipe.per100)).toEqual(v.expected.per100);
      expect(toStored(recipe.perServing)).toEqual(v.expected.perServing);

      // Logging 1 serving from the unrounded values matches the hand-calculated serving.
      const logged = nutrientsFor(
        { kind: 'RECIPE', per100: recipe.per100, servingSize: recipe.servingSize },
        1,
        'serving',
      );
      expect(toStored(logged)).toEqual(v.expected.oneServingLogged);
    });
  }

  it('needs ingredients, servings and a positive weight', () => {
    expect(() => computeRecipe({ ingredients: [], cookedWeightG: null, servings: 1 })).toThrow();
    const oats = [{ food: foods.oats!, quantity: 10, unit: 'g' as const }];
    expect(() => computeRecipe({ ingredients: oats, cookedWeightG: null, servings: 0 })).toThrow();
    expect(() => computeRecipe({ ingredients: oats, cookedWeightG: 0, servings: 1 })).toThrow();
  });
});

describe('caloriesFromMacros', () => {
  it('uses 4/4/9 kcal per gram', () => {
    expect(caloriesFromMacros(12.6, 0.7, 9.5).toNumber()).toBe(138.7);
    expect(roundHalfUp(caloriesFromMacros('0.1', '0.2', '0').toString(), 2)).toBe(1.2);
  });
});
