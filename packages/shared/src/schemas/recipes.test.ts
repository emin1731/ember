import { describe, expect, it } from 'vitest';
import { toPrecise } from '../nutrition/calculator.js';
import { foodOrRecipeRequestSchema, recipeRequestSchema } from './recipes.js';

const id = (n: number) => `0193a5c2-0000-7000-8000-00000000000${n}`;
const oatmeal = {
  kind: 'RECIPE',
  name: ' Morning oatmeal ',
  servings: 2,
  ingredients: [
    { foodId: id(1), quantity: 80, unit: 'g' },
    { foodId: id(2), quantity: 250, unit: 'ml' },
    { foodId: id(3), quantity: 1, unit: 'piece' },
  ],
} as const;

const paths = (input: unknown) =>
  recipeRequestSchema.safeParse(input).error?.issues.map((i) => i.path.join('.')) ?? [];

describe('recipeRequestSchema', () => {
  it('normalizes: automatic weight, serving as default unit, empty note', () => {
    expect(recipeRequestSchema.parse({ ...oatmeal, note: '' })).toEqual({
      ...oatmeal,
      name: 'Morning oatmeal',
      note: null,
      cookedWeightG: null,
      defaultUnit: 'serving',
    });
  });

  it('needs 1–50 ingredients with valid quantities and units', () => {
    expect(paths({ ...oatmeal, ingredients: [] })).toEqual(['ingredients']);
    expect(paths({ ...oatmeal, ingredients: Array(51).fill(oatmeal.ingredients[0]) })).toEqual([
      'ingredients',
    ]);
    expect(
      paths({ ...oatmeal, ingredients: [{ foodId: id(1), quantity: 0, unit: 'serving' }] }).sort(),
    ).toEqual(['ingredients.0.quantity', 'ingredients.0.unit']);
  });

  it('limits servings and the weighed cooked weight', () => {
    expect(paths({ ...oatmeal, servings: 0 })).toEqual(['servings']);
    expect(paths({ ...oatmeal, servings: 101 })).toEqual(['servings']);
    expect(paths({ ...oatmeal, cookedWeightG: 0 })).toEqual(['cookedWeightG']);
    expect(paths({ ...oatmeal, cookedWeightG: 420 })).toEqual([]);
  });
});

describe('foodOrRecipeRequestSchema', () => {
  it('picks the schema by kind', () => {
    expect(foodOrRecipeRequestSchema.parse(oatmeal).kind).toBe('RECIPE');
    const food = foodOrRecipeRequestSchema.parse({
      kind: 'FOOD',
      name: 'Egg',
      baseUnit: 'g',
      calories100: null,
      protein100: 12.6,
      carbs100: 0.7,
      fat100: 9.5,
    });
    expect(food).toMatchObject({ kind: 'FOOD', calories100: 138.7 });
    const bad = foodOrRecipeRequestSchema.safeParse({ ...oatmeal, servings: 0 });
    expect(bad.error?.issues.map((i) => i.path.join('.'))).toEqual(['servings']);
  });
});

describe('toPrecise', () => {
  it('keeps 6 decimals', () => {
    expect(
      toPrecise({ calories: '130.7142857142857', protein: 1, carbs: 0, fat: 0 }).calories,
    ).toBe(130.714286);
  });
});
