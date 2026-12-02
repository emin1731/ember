import { describe, expect, it } from 'vitest';
import { caloriesFromMacroGoals, goalRequestSchema } from './goals.js';

const goal = { calories: 2200, protein: 150, carbs: 220, fat: 70 };

describe('goalRequestSchema', () => {
  it('accepts whole numbers within the limits, with an optional effective date', () => {
    expect(goalRequestSchema.parse(goal)).toEqual(goal);
    expect(goalRequestSchema.parse({ ...goal, effectiveFrom: '2026-12-02' }).effectiveFrom).toBe(
      '2026-12-02',
    );
  });

  it('rejects fractions, out-of-range values and bad dates', () => {
    const result = goalRequestSchema.safeParse({
      calories: 499,
      protein: 150.5,
      carbs: 2001,
      fat: -1,
      effectiveFrom: '2026-02-30',
    });
    expect(result.error?.issues.map((i) => i.path.join('.')).sort()).toEqual([
      'calories',
      'carbs',
      'effectiveFrom',
      'fat',
      'protein',
    ]);
  });
});

describe('caloriesFromMacroGoals', () => {
  it('uses 4/4/9', () => {
    expect(caloriesFromMacroGoals(150, 220, 70)).toBe(2110);
  });
});
