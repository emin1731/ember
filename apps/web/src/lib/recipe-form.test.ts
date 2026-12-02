import type { FoodResponse } from '@ember/shared';
import { describe, expect, it } from 'vitest';
import { EGG_FOOD } from '@/test/fixtures';
import {
  emptyRecipeForm,
  lineFor,
  previewRecipe,
  toRecipeRequest,
  unitsFor,
  type RecipeFormState,
} from './recipe-form';

const food = (overrides: Partial<FoodResponse>): FoodResponse => ({
  ...EGG_FOOD,
  pieceSize: null,
  pieceLabel: null,
  defaultUnit: 'g',
  ...overrides,
});
const OATS = food({
  id: '0193a5c2-0000-7000-8000-0000000000f2',
  name: 'Oats',
  calories100: 379,
  protein100: 13.2,
  carbs100: 67.7,
  fat100: 6.5,
});
const MILK = food({
  id: '0193a5c2-0000-7000-8000-0000000000f3',
  name: 'Milk',
  baseUnit: 'ml',
  defaultUnit: 'ml',
  calories100: 64,
  protein100: 3.4,
  carbs100: 4.8,
  fat100: 3.6,
});

function oatmeal(overrides: Partial<RecipeFormState> = {}): RecipeFormState {
  const oats = { ...lineFor(OATS), quantity: '80' };
  const milk = { ...lineFor(MILK), quantity: '250' };
  const egg = lineFor(EGG_FOOD);
  return {
    ...emptyRecipeForm(),
    name: 'Morning oatmeal',
    servings: '2',
    weighed: true,
    cookedWeight: '420',
    lines: [oats, milk, egg],
    ...overrides,
  };
}

describe('recipe form', () => {
  it('starts lines at 1 piece or 100 g/ml in the food’s unit', () => {
    expect(lineFor(EGG_FOOD)).toMatchObject({ quantity: '1', unit: 'piece' });
    expect(lineFor(MILK)).toMatchObject({ quantity: '100', unit: 'ml' });
    expect(unitsFor(lineFor(EGG_FOOD).food)).toEqual(['g', 'piece']);
    expect(unitsFor(lineFor(MILK).food)).toEqual(['ml']);
  });

  it('previews the oatmeal like the hand-calculated vector', () => {
    const preview = previewRecipe(oatmeal())!;
    expect(preview).toMatchObject({
      cookedWeightG: 420,
      servingSize: 210,
      total: { calories: 549, protein: 26.62, carbs: 66.58, fat: 19.9 },
      per100: { calories: 130.71, protein: 6.34, carbs: 15.85, fat: 4.74 },
      perServing: { calories: 274.5, protein: 13.31, carbs: 33.29, fat: 9.95 },
    });
    expect(Object.values(preview.lineCalories)).toEqual([303.2, 160, 85.8]);
  });

  it('uses the sum of ingredients when the weight is automatic', () => {
    expect(previewRecipe(oatmeal({ weighed: false }))).toMatchObject({
      cookedWeightG: 390,
      servingSize: 195,
    });
  });

  it('turns the form into a request, or field errors', () => {
    const ok = toRecipeRequest(oatmeal({ note: '  ' }));
    expect(ok).toMatchObject({
      ok: true,
      request: { kind: 'RECIPE', note: null, cookedWeightG: 420, servings: 2 },
    });
    const bad = toRecipeRequest(
      oatmeal({ name: '', servings: '0', lines: [{ ...lineFor(OATS), quantity: 'x' }] }),
    );
    expect(bad.ok).toBe(false);
    expect(Object.keys(!bad.ok ? bad.errors : {}).sort()).toEqual([
      'ingredients.0.quantity',
      'name',
      'servings',
    ]);
    expect(toRecipeRequest(oatmeal({ lines: [] }))).toMatchObject({
      ok: false,
      errors: { ingredients: 'Add at least one ingredient' },
    });
  });
});
