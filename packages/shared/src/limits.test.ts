import { describe, expect, it } from 'vitest';
import { LIMITS } from './limits.js';
import { problemDetailsSchema } from './schemas/common.js';

describe('LIMITS', () => {
  it('matches spec §4.1 for the values other code depends on', () => {
    expect(LIMITS.password).toEqual({ minLength: 10, maxLength: 128 });
    expect(LIMITS.food.macroSumPer100GMax).toBe(101);
    expect(LIMITS.recipe.ingredientsMax).toBe(50);
    expect(LIMITS.entry.perDayMax).toBe(100);
    expect(LIMITS.import.foodsMax).toBe(1_000);
    expect(LIMITS.dates.min).toBe('2000-01-01');
  });
});

describe('problemDetailsSchema', () => {
  it('keeps extension members such as recipes on food-in-use', () => {
    const parsed = problemDetailsSchema.parse({
      type: '/problems/food-in-use',
      title: 'Food is used in recipes',
      status: 409,
      recipes: [{ id: 'r1', name: 'Oatmeal' }],
    });
    expect(parsed.recipes).toEqual([{ id: 'r1', name: 'Oatmeal' }]);
  });
});
