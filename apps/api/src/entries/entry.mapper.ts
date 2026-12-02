import { allowedUnits, type EntryResponse, type Loggable } from '@ember/shared';
import type { EntryRow } from './entries.repository.js';

const num = (value: string | null): number | null => (value === null ? null : Number(value));

/** The nutrition an entry copied when it was logged, in calculator form; null for quick adds. */
export function snapshotOf(row: EntryRow): Loggable | null {
  if (row.entryType === 'QUICK') return null;
  const per100 = {
    calories: row.calories100!,
    protein: row.protein100!,
    carbs: row.carbs100!,
    fat: row.fat100!,
  };
  return row.entryType === 'RECIPE'
    ? { kind: 'RECIPE', per100, servingSize: row.servingSize! }
    : { kind: 'FOOD', baseUnit: row.baseUnit!, per100, pieceSize: row.pieceSize };
}

export function toEntryResponse(row: EntryRow): EntryResponse {
  const snapshot = snapshotOf(row);
  return {
    id: row.id,
    entryType: row.entryType,
    foodId: row.foodId,
    name: row.name,
    meal: row.meal,
    date: row.logDate,
    position: row.position,
    quantity: num(row.quantity),
    unit: row.unit,
    pieceLabel: row.pieceLabel,
    baseAmount: num(row.baseAmount),
    units: snapshot ? allowedUnits(snapshot) : [],
    snapshot: snapshot && {
      baseUnit: row.baseUnit!,
      per100: {
        calories: Number(row.calories100),
        protein: Number(row.protein100),
        carbs: Number(row.carbs100),
        fat: Number(row.fat100),
      },
      pieceSize: num(row.pieceSize),
      servingSize: num(row.servingSize),
    },
    calories: Number(row.calories),
    protein: Number(row.protein),
    carbs: Number(row.carbs),
    fat: Number(row.fat),
  };
}
