import { describe, expect, it } from 'vitest';
import { foodListQuerySchema, foodRequestSchema } from './foods.js';

const egg = {
  kind: 'FOOD',
  name: ' Egg ',
  baseUnit: 'g',
  calories100: 143,
  protein100: 12.6,
  carbs100: 0.7,
  fat100: 9.5,
  pieceSize: 60,
  pieceLabel: 'egg',
  defaultUnit: 'piece',
} as const;

function issues(input: unknown) {
  const result = foodRequestSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
}

describe('foodRequestSchema', () => {
  it('normalizes a valid food', () => {
    expect(foodRequestSchema.parse({ ...egg, note: '  ' })).toEqual({
      ...egg,
      name: 'Egg',
      note: null,
    });
  });

  it('fills missing calories from the macros (4/4/9) and the default unit from the base unit', () => {
    const food = foodRequestSchema.parse({
      kind: 'FOOD',
      name: 'Oats',
      baseUnit: 'g',
      calories100: null,
      protein100: 13.2,
      carbs100: 67.7,
      fat100: 6.5,
    });
    expect(food.calories100).toBe(382.1);
    expect(food.defaultUnit).toBe('g');
    expect(food.pieceSize).toBeNull();
  });

  it('allows at most 2 decimals, checked exactly', () => {
    expect(issues({ ...egg, protein100: 12.605 })).toEqual(['protein100: Use at most 2 decimals']);
    expect(issues({ ...egg, protein100: 0.1 + 0.2 })).toEqual([
      'protein100: Use at most 2 decimals',
    ]);
    expect(issues({ ...egg, protein100: 12.61 })).toEqual([]);
  });

  it('limits each macro to 100 g per 100 g, or 200 per 100 ml', () => {
    expect(issues({ ...egg, carbs100: 100.5, protein100: 0, fat100: 0 })).toContain(
      'carbs100: Must be at most 100 g per 100 g',
    );
    expect(issues({ ...egg, carbs100: 201 })).toContain('carbs100: Must be at most 200');
  });

  it('limits combined macros for g foods only (honey per 100 ml is fine)', () => {
    const honey = {
      kind: 'FOOD',
      name: 'Honey',
      calories100: 420,
      protein100: 0.4,
      carbs100: 116,
      fat100: 0,
    };
    expect(issues({ ...honey, baseUnit: 'ml' })).toEqual([]);
    expect(issues({ ...egg, protein100: 50, carbs100: 40, fat100: 11.5 })).toContain(
      'macros: Protein, carbs and fat add up to more than 100 g per 100 g',
    );
    expect(issues({ ...egg, protein100: 50, carbs100: 40, fat100: 11 })).toEqual([]);
  });

  it('needs a piece size for a label and for logging in pieces', () => {
    expect(issues({ ...egg, pieceSize: null, defaultUnit: 'g' })).toEqual([
      'pieceSize: Enter the size of one piece',
    ]);
    expect(issues({ ...egg, pieceSize: null, pieceLabel: null })).toEqual([
      'defaultUnit: Add a piece size to log in pieces',
    ]);
    expect(issues({ ...egg, pieceSize: 0 })).toContain('pieceSize: Must be more than 0');
  });

  it('only allows the base unit or pieces as default unit', () => {
    expect(issues({ ...egg, defaultUnit: 'ml' })).toEqual([
      'defaultUnit: Log this food in g or pieces',
    ]);
  });

  it('asks for calories when the macros exceed 1,000 kcal', () => {
    expect(
      issues({
        kind: 'FOOD',
        name: 'Syrup',
        baseUnit: 'ml',
        calories100: null,
        protein100: 0,
        carbs100: 200,
        fat100: 50,
      }),
    ).toEqual(['calories100: Enter the calories; the macros add up to more than 1,000 kcal']);
  });

  it('rejects unknown fields and other kinds', () => {
    expect(issues({ ...egg, sugar: 1 }).length).toBeGreaterThan(0);
    expect(issues({ ...egg, kind: 'RECIPE' }).length).toBeGreaterThan(0);
  });
});

describe('foodListQuerySchema', () => {
  it('parses query-string values', () => {
    expect(
      foodListQuerySchema.parse({ q: ' egg ', archived: 'false', page: '2', size: '50' }),
    ).toEqual({
      q: 'egg',
      archived: false,
      page: 2,
      size: 50,
    });
    expect(foodListQuerySchema.parse({ archived: 'true', q: '' })).toEqual({
      q: undefined,
      archived: true,
      page: 1,
      size: 20,
    });
  });

  it('caps the page size', () => {
    expect(foodListQuerySchema.safeParse({ size: '101' }).success).toBe(false);
  });
});
