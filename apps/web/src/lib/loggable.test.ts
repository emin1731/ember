import { describe, expect, it } from 'vitest';
import { EGG_FOOD } from '@/test/fixtures';
import { defaultQuantity, loggableFromFood, preview, startUnit } from './loggable';

describe('loggable helpers', () => {
  const egg = loggableFromFood(EGG_FOOD)!;

  it('turns library foods into calculator items, but not recipes (yet)', () => {
    expect(egg).toMatchObject({ kind: 'FOOD', baseUnit: 'g', pieceSize: 60 });
    expect(loggableFromFood({ ...EGG_FOOD, kind: 'RECIPE', calories100: null })).toBeNull();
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
