import type { DayResponse, EntryResponse } from '@ember/shared';
import { describe, expect, it } from 'vitest';
import { findEntry, nextPosition, replaceEntry, withEntry, withoutEntry } from './day';

const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };
const emptyDay: DayResponse = {
  date: '2026-12-02',
  meals: (['BREAKFAST', 'LUNCH', 'DINNER', 'SNACKS'] as const).map((meal) => ({
    meal,
    entries: [],
    totals: zero,
  })),
  totals: zero,
  goal: null,
};

const entry = (id: string, overrides: Partial<EntryResponse> = {}): EntryResponse => ({
  id,
  entryType: 'QUICK',
  foodId: null,
  name: id,
  meal: 'BREAKFAST',
  date: '2026-12-02',
  position: 0,
  quantity: null,
  unit: null,
  pieceLabel: null,
  baseAmount: null,
  units: [],
  snapshot: null,
  calories: 0.1,
  protein: 0.2,
  carbs: 0,
  fat: 0,
  ...overrides,
});

describe('day cache helpers', () => {
  it('adds entries by position and recomputes totals exactly', () => {
    let day = withEntry(emptyDay, entry('b', { position: 1 }));
    day = withEntry(day, entry('a', { position: 0, calories: 0.2 }));
    expect(day.meals[0]!.entries.map((e) => e.id)).toEqual(['a', 'b']);
    expect(day.meals[0]!.totals.calories).toBe(0.3); // not 0.30000000000000004
    expect(day.totals).toEqual({ calories: 0.3, protein: 0.4, carbs: 0, fat: 0 });
  });

  it('ignores entries of another day', () => {
    expect(withEntry(emptyDay, entry('x', { date: '2026-12-03' }))).toBe(emptyDay);
  });

  it('removes and replaces entries, also across meals', () => {
    let day = withEntry(emptyDay, entry('a'));
    day = replaceEntry(day, 'a', entry('a', { meal: 'DINNER', calories: 5 }));
    expect(day.meals[0]!.entries).toEqual([]);
    expect(findEntry(day, 'a')?.meal).toBe('DINNER');
    expect(day.totals.calories).toBe(5);
    expect(withoutEntry(day, 'a').totals).toEqual(zero);
  });

  it('knows the next position in a meal', () => {
    expect(nextPosition(emptyDay, 'LUNCH')).toBe(0);
    const day = withEntry(emptyDay, entry('a', { meal: 'LUNCH', position: 4 }));
    expect(nextPosition(day, 'LUNCH')).toBe(5);
  });
});
