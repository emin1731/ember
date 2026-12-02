import {
  allowedUnits,
  nutrientsFor,
  toStored,
  type EntrySnapshot,
  type FoodResponse,
  type Loggable,
  type NutrientTotals,
  type Unit,
} from '@ember/shared';
import { parseDecimal } from './food-form';

/** A food or recipe from the library in calculator form; null if it has no values (yet). */
export function loggableFromFood(food: FoodResponse): Loggable | null {
  if (
    food.calories100 === null ||
    food.protein100 === null ||
    food.carbs100 === null ||
    food.fat100 === null
  ) {
    return null;
  }
  const per100 = {
    calories: food.calories100,
    protein: food.protein100,
    carbs: food.carbs100,
    fat: food.fat100,
  };
  if (food.kind === 'RECIPE') {
    const servingSize = food.recipe?.servingSize;
    return servingSize == null ? null : { kind: 'RECIPE', per100, servingSize };
  }
  return { kind: 'FOOD', baseUnit: food.baseUnit, per100, pieceSize: food.pieceSize };
}

/** An entry's snapshot in calculator form (food or recipe entries). */
export function loggableFromSnapshot(snapshot: EntrySnapshot, entryType: string): Loggable {
  return entryType === 'RECIPE'
    ? { kind: 'RECIPE', per100: snapshot.per100, servingSize: snapshot.servingSize ?? 0 }
    : {
        kind: 'FOOD',
        baseUnit: snapshot.baseUnit,
        per100: snapshot.per100,
        pieceSize: snapshot.pieceSize,
      };
}

/** The starting quantity for a unit: 1 piece or serving, otherwise 100 g or ml (spec §8.3). */
export function defaultQuantity(unit: Unit): string {
  return unit === 'piece' || unit === 'serving' ? '1' : '100';
}

/** The unit to start with: the food's default unit when allowed, else its base unit. */
export function startUnit(item: Loggable, preferred: Unit): Unit {
  const units = allowedUnits(item);
  return units.includes(preferred) ? preferred : units[0]!;
}

/** Live preview of a typed quantity; null while the input is not a valid positive number. */
export function preview(item: Loggable, quantity: string, unit: Unit): NutrientTotals | null {
  const q = parseDecimal(quantity);
  if (q === null || Number.isNaN(q) || q <= 0) return null;
  try {
    return toStored(nutrientsFor(item, q, unit));
  } catch {
    return null;
  }
}
