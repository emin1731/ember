import { describe, expect, it } from 'vitest';
import { sumStored } from '../nutrition/calculator.js';
import {
  copyEntriesRequestSchema,
  createEntryRequestSchema,
  quickEntryRequestSchema,
  updateEntryRequestSchema,
} from './entries.js';

const id = '0193a5c2-0000-7000-8000-000000000001';

describe('entry schemas', () => {
  it('accepts a food entry with a 3-decimal quantity', () => {
    const entry = {
      date: '2026-12-02',
      meal: 'BREAKFAST',
      foodId: id,
      quantity: 0.333,
      unit: 'serving',
    };
    expect(createEntryRequestSchema.parse(entry)).toEqual(entry);
    expect(createEntryRequestSchema.safeParse({ ...entry, quantity: 0.3333 }).success).toBe(false);
    expect(createEntryRequestSchema.safeParse({ ...entry, quantity: 0 }).success).toBe(false);
    expect(createEntryRequestSchema.safeParse({ ...entry, date: '2026-02-30' }).success).toBe(
      false,
    );
  });

  it('defaults blank quick-add macros to 0', () => {
    expect(
      quickEntryRequestSchema.parse({
        date: '2026-12-02',
        meal: 'SNACKS',
        name: ' Cake ',
        calories: 350,
        fat: null,
      }),
    ).toEqual({
      date: '2026-12-02',
      meal: 'SNACKS',
      name: 'Cake',
      calories: 350,
      protein: 0,
      carbs: 0,
      fat: 0,
    });
  });

  it('needs at least one field to update', () => {
    expect(updateEntryRequestSchema.safeParse({}).success).toBe(false);
    expect(updateEntryRequestSchema.safeParse({ meal: 'LUNCH' }).success).toBe(true);
  });

  it('only allows a target meal together with a source meal', () => {
    expect(
      copyEntriesRequestSchema.safeParse({
        fromDate: '2026-12-01',
        toDate: '2026-12-02',
        toMeal: 'LUNCH',
      }).success,
    ).toBe(false);
    expect(
      copyEntriesRequestSchema.safeParse({
        fromDate: '2026-12-01',
        toDate: '2026-12-02',
        fromMeal: 'LUNCH',
      }).success,
    ).toBe(true);
  });
});

describe('sumStored', () => {
  it('sums stored totals exactly and rounds for storage', () => {
    expect(
      sumStored([
        { calories: 171.6, protein: 15.12, carbs: 0.84, fat: 11.4 },
        { calories: '0.1', protein: '0.2', carbs: 0, fat: 0 },
      ]),
    ).toEqual({ calories: 171.7, protein: 15.32, carbs: 0.84, fat: 11.4 });
    expect(sumStored([])).toEqual({ calories: 0, protein: 0, carbs: 0, fat: 0 });
  });
});
