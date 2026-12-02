import { describe, expect, it } from 'vitest';
import { checkCalories, emptyFoodForm, foodFormSchema, parseDecimal } from './food-form';

describe('parseDecimal', () => {
  it('reads dots and commas, and empty as null', () => {
    expect(parseDecimal('12.5')).toBe(12.5);
    expect(parseDecimal(' 12,5 ')).toBe(12.5);
    expect(parseDecimal('.5')).toBe(0.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('12a')).toBeNaN();
    expect(parseDecimal('1.2.3')).toBeNaN();
  });
});

describe('foodFormSchema', () => {
  const egg = {
    ...emptyFoodForm('Egg'),
    protein100: '12,6',
    carbs100: '0.7',
    fat100: '9.5',
    pieceSize: '60',
    pieceLabel: 'egg',
    defaultUnit: 'piece' as const,
  };

  it('turns form text into a normalized request', () => {
    expect(foodFormSchema.parse(egg)).toEqual({
      kind: 'FOOD',
      name: 'Egg',
      note: null,
      baseUnit: 'g',
      calories100: 138.7, // empty → from macros
      protein100: 12.6,
      carbs100: 0.7,
      fat100: 9.5,
      pieceSize: 60,
      pieceLabel: 'egg',
      defaultUnit: 'piece',
    });
  });

  it('uses the base unit as default unit for "base"', () => {
    const milk = {
      ...emptyFoodForm('Milk'),
      baseUnit: 'ml' as const,
      protein100: '3',
      carbs100: '5',
      fat100: '3',
    };
    expect(foodFormSchema.parse(milk).defaultUnit).toBe('ml');
  });

  it('reports errors on the form field names', () => {
    const result = foodFormSchema.safeParse({ ...egg, protein100: '', fat100: 'abc', name: ' ' });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join('.')).sort()).toEqual([
      'fat100',
      'name',
      'protein100',
    ]);
  });
});

describe('checkCalories', () => {
  it('computes kcal from macros once all three are filled in', () => {
    expect(checkCalories('', '12.6', '0.7', '')).toEqual({ fromMacros: null, mismatch: false });
    expect(checkCalories('', '12.6', '0.7', '9.5')).toEqual({ fromMacros: 139, mismatch: false });
  });

  it('warns when entered calories differ by more than 15%', () => {
    expect(checkCalories('143', '12.6', '0.7', '9.5').mismatch).toBe(false); // label rounding
    expect(checkCalories('160', '12.6', '0.7', '9.5').mismatch).toBe(false); // 13%
    expect(checkCalories('170', '12.6', '0.7', '9.5').mismatch).toBe(true); // 18%
    expect(checkCalories('100', '12.6', '0.7', '9.5').mismatch).toBe(true);
  });
});
