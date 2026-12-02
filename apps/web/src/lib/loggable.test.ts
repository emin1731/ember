import { describe, expect, it } from 'vitest';
import { EGG_FOOD, OATMEAL_RECIPE } from '@/test/fixtures';
import { defaultQuantity, loggableFromFood, preview, startUnit } from './loggable';

describe('loggable helpers', () => {
  const egg = loggableFromFood(EGG_FOOD)!;

  it('turns library foods and recipes into calculator items', () => {
    expect(egg).toMatchObject({ kind: 'FOOD', baseUnit: 'g', pieceSize: 60 });
    expect(loggableFromFood(OATMEAL_RECIPE)).toMatchObject({ kind: 'RECIPE', servingSize: 210 });
    expect(loggableFromFood({ ...OATMEAL_RECIPE, calories100: null })).toBeNull();
  });

  it('previews 1 serving of a recipe exactly as the API logs it', () => {
    const oatmeal = loggableFromFood(OATMEAL_RECIPE)!;
    expect(startUnit(oatmeal, 'serving')).toBe('serving');
    expect(preview(oatmeal, '1', 'serving')).toEqual({
      calories: 274.5,
      protein: 13.31,
      carbs: 33.29,
      fat: 9.95,
    });
    expect(preview(oatmeal, '100', 'g')?.calories).toBe(130.71);
  });

  it('starts with the default unit and 1 piece or 100 g', () => {
    expect(startUnit(egg, 'piece')).toBe('piece');
    expect(startUnit(egg, 'serving')).toBe('g');
    expect(defaultQuantity('piece')).toBe('1');
    expect(defaultQuantity('g')).toBe('100');
  });

  it('previews exactly what the API will store', () => {
    expect(preview(egg, '2', 'piece')).toEqual({
      calories: 171.6,
      protein: 15.12,
      carbs: 0.84,
      fat: 11.4,
    });
    expect(preview(egg, '1,5', 'piece')?.calories).toBe(128.7);
    expect(preview(egg, '', 'piece')).toBeNull();
    expect(preview(egg, '0', 'g')).toBeNull();
    expect(preview(egg, '2', 'ml')).toBeNull();
  });
});
