import { sumStored, type DayResponse, type EntryResponse } from '@ember/shared';

/**
 * Pure helpers for updating a cached day (optimistic adds, edits and deletes). Totals are
 * recomputed with the same exact sum the API uses, so they match once the server answers.
 */
export function recomputeTotals(day: DayResponse): DayResponse {
  const meals = day.meals.map((m) => ({ ...m, totals: sumStored(m.entries) }));
  return { ...day, meals, totals: sumStored(meals.flatMap((m) => m.entries)) };
}

export function findEntry(day: DayResponse, id: string): EntryResponse | undefined {
  return day.meals.flatMap((m) => m.entries).find((e) => e.id === id);
}

/** Adds an entry to its meal, ordered by position. */
export function withEntry(day: DayResponse, entry: EntryResponse): DayResponse {
  if (entry.date !== day.date) return day;
  return recomputeTotals({
    ...day,
    meals: day.meals.map((m) =>
      m.meal === entry.meal
        ? { ...m, entries: [...m.entries, entry].sort((a, b) => a.position - b.position) }
        : m,
    ),
  });
}

export function withoutEntry(day: DayResponse, id: string): DayResponse {
  return recomputeTotals({
    ...day,
    meals: day.meals.map((m) => ({ ...m, entries: m.entries.filter((e) => e.id !== id) })),
  });
}

/** Replaces an entry (it may have moved to another meal, or to another day). */
export function replaceEntry(day: DayResponse, id: string, entry: EntryResponse): DayResponse {
  return withEntry(withoutEntry(day, id), entry);
}

/** The next position at the end of a meal (as the API assigns it). */
export function nextPosition(day: DayResponse, meal: EntryResponse['meal']): number {
  const entries = day.meals.find((m) => m.meal === meal)?.entries ?? [];
  return entries.reduce((max, e) => Math.max(max, e.position), -1) + 1;
}
