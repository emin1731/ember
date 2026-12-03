import { describe, expect, it } from 'vitest';
import {
  importFileSchema,
  importItemName,
  importQuerySchema,
  parseImportItem,
  toExportedFood,
} from './import.js';

const YOGURT = {
  name: 'Greek yogurt 2%',
  per: '100g',
  calories: 73,
  protein: 10,
  carbs: 3.6,
  fat: 2,
};
const EGG = {
  name: 'Egg',
  per: '100g',
  calories: 143,
  protein: 12.6,
  carbs: 0.7,
  fat: 9.5,
  pieceSize: 60,
  pieceLabel: 'egg',
  defaultUnit: 'piece',
};

const reasons = (item: unknown) => {
  const result = parseImportItem(item);
  return result.success ? [] : result.reasons;
};

describe('importFileSchema', () => {
  it('accepts version 1 with 1 to 1,000 foods and ignores unknown fields', () => {
    expect(importFileSchema.safeParse({ version: 1, foods: [YOGURT], app: 'x' }).success).toBe(
      true,
    );
    expect(
      importFileSchema.safeParse({ version: 1, exportedAt: 'whenever', foods: [{}] }).success,
    ).toBe(true);
  });

  it('rejects other versions, missing or empty food lists, and too many foods', () => {
    const issues = (value: unknown) =>
      importFileSchema.safeParse(value).error?.issues.map((i) => [i.path.join('.'), i.message]);
    expect(issues({ version: 2, foods: [YOGURT] })).toEqual([
      ['version', 'Only version 1 files can be imported'],
    ]);
    expect(issues({ version: 1 })).toEqual([['foods', 'Add a "foods" list']]);
    expect(issues({ version: 1, foods: [] })).toEqual([['foods', 'The file has no foods']]);
    expect(issues({ version: 1, foods: Array(1001).fill(YOGURT) })).toEqual([
      ['foods', 'Import at most 1,000 foods at a time'],
    ]);
    expect(importFileSchema.safeParse([YOGURT]).success).toBe(false);
  });
});

describe('parseImportItem', () => {
  it('maps the file format to a normalized food', () => {
    expect(parseImportItem(YOGURT)).toEqual({
      success: true,
      food: {
        name: 'Greek yogurt 2%',
        note: null,
        baseUnit: 'g',
        calories100: 73,
        protein100: 10,
        carbs100: 3.6,
        fat100: 2,
        pieceSize: null,
        pieceLabel: null,
        defaultUnit: 'g',
      },
    });
    expect(parseImportItem({ ...EGG, color: 'white' })).toMatchObject({
      success: true,
      food: { pieceSize: 60, pieceLabel: 'egg', defaultUnit: 'piece' },
    });
  });

  it('calculates missing calories from the macros and maps 100ml to ml', () => {
    const { calories: _calories, ...noCalories } = YOGURT;
    expect(parseImportItem({ ...noCalories, per: '100ml' })).toMatchObject({
      success: true,
      food: { baseUnit: 'ml', calories100: 72.4, defaultUnit: 'ml' },
    });
  });

  it('reports every problem with the file’s field names', () => {
    expect(reasons({ ...YOGURT, per: '1kg', calories: 1001, fat: 'lots' })).toEqual([
      { field: 'per', message: 'Use "100g" or "100ml"' },
      { field: 'calories', message: 'Must be at most 1,000' },
      { field: 'fat', message: 'Enter a number' },
    ]);
    expect(reasons({ ...YOGURT, protein: 60, carbs: 50 })).toEqual([
      { field: 'macros', message: 'Protein, carbs and fat add up to more than 100 g per 100 g' },
    ]);
    expect(reasons({ ...YOGURT, pieceLabel: 'cup' })).toEqual([
      { field: 'pieceSize', message: 'Enter the size of one piece' },
    ]);
    expect(reasons({ ...YOGURT, name: '  ', protein: 10.123 })).toEqual([
      { field: 'name', message: 'Enter a name' },
      { field: 'protein', message: 'Use at most 2 decimals' },
    ]);
    expect(reasons({ ...YOGURT, defaultUnit: 'piece' })).toEqual([
      { field: 'defaultUnit', message: 'Add a piece size to log in pieces' },
    ]);
    expect(reasons('Egg')).toEqual([{ field: 'item', message: 'Each food must be an object' }]);
  });

  it('finds a usable name for reports', () => {
    expect(importItemName({ name: '  Egg ' })).toBe('Egg');
    expect(importItemName({ name: '' })).toBeNull();
    expect(importItemName({ name: 4 })).toBeNull();
    expect(importItemName(null)).toBeNull();
  });
});

describe('toExportedFood', () => {
  it('writes the file format, leaving out empty optional fields, and parses back the same', () => {
    for (const item of [YOGURT, EGG]) {
      const parsed = parseImportItem(item);
      if (!parsed.success) throw new Error('expected a valid item');
      const exported = toExportedFood(parsed.food);
      expect(exported).toEqual({ defaultUnit: item.defaultUnit ?? 'g', ...item });
      expect(parseImportItem(exported)).toEqual(parsed);
    }
  });
});

describe('importQuerySchema', () => {
  it('defaults to skipping duplicates', () => {
    expect(importQuerySchema.parse({})).toEqual({ duplicateStrategy: 'SKIP' });
    expect(importQuerySchema.parse({ duplicateStrategy: 'UPDATE' })).toEqual({
      duplicateStrategy: 'UPDATE',
    });
    expect(importQuerySchema.safeParse({ duplicateStrategy: 'MERGE' }).success).toBe(false);
  });
});
