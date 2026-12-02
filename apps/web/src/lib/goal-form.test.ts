import { describe, expect, it } from 'vitest';
import { goalFormDefaults, goalFormSchema, macroHint, parseWhole } from './goal-form';

describe('parseWhole', () => {
  it('reads whole numbers, ignoring spaces', () => {
    expect(parseWhole('2200')).toBe(2200);
    expect(parseWhole('2 200')).toBe(2200);
    expect(parseWhole('')).toBeNull();
    expect(parseWhole('22.5')).toBeNaN();
  });
});

describe('goalFormSchema', () => {
  it('turns form text into a goal request', () => {
    expect(
      goalFormSchema.parse({
        effectiveFrom: '2026-12-02',
        calories: '2200',
        protein: '150',
        carbs: '220',
        fat: '70',
      }),
    ).toEqual({ effectiveFrom: '2026-12-02', calories: 2200, protein: 150, carbs: 220, fat: 70 });
  });

  it('reports errors on the form fields', () => {
    const result = goalFormSchema.safeParse({
      effectiveFrom: '',
      calories: '100',
      protein: '',
      carbs: '1.5',
      fat: '70',
    });
    expect(result.error?.issues.map((i) => i.path[0]).sort()).toEqual([
      'calories',
      'carbs',
      'effectiveFrom',
      'protein',
    ]);
  });

  it('prefills from the current goal, effective today', () => {
    expect(
      goalFormDefaults('2026-12-02', {
        id: 'x',
        effectiveFrom: '2026-11-01',
        calories: 2000,
        protein: 1,
        carbs: 2,
        fat: 3,
      }),
    ).toEqual({
      effectiveFrom: '2026-12-02',
      calories: '2000',
      protein: '1',
      carbs: '2',
      fat: '3',
    });
  });
});

describe('macroHint', () => {
  it('adds up the macro goals and flags a gap of more than 10%', () => {
    expect(macroHint('2200', '150', '220', '')).toEqual({ macroCalories: null, mismatch: false });
    expect(macroHint('2200', '150', '220', '70')).toEqual({ macroCalories: 2110, mismatch: false });
    expect(macroHint('2600', '150', '220', '70')).toEqual({ macroCalories: 2110, mismatch: true });
  });
});
