import type { FoodRequest, FoodResponse } from '@ember/shared';
import type { FoodRow, FoodValues } from './foods.repository.js';

const toNumber = (value: string | null): number | null => (value === null ? null : Number(value));
const toNumeric = (value: number | null): string | null => (value === null ? null : String(value));

export function toFoodResponse(row: FoodRow): FoodResponse {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    note: row.note,
    baseUnit: row.baseUnit,
    calories100: toNumber(row.calories100),
    protein100: toNumber(row.protein100),
    carbs100: toNumber(row.carbs100),
    fat100: toNumber(row.fat100),
    pieceSize: toNumber(row.pieceSize),
    pieceLabel: row.pieceLabel,
    defaultUnit: row.defaultUnit,
    archived: row.archivedAt !== null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function foodValues(food: FoodRequest): FoodValues {
  return {
    kind: 'FOOD',
    name: food.name,
    note: food.note,
    baseUnit: food.baseUnit,
    calories100: toNumeric(food.calories100),
    protein100: toNumeric(food.protein100),
    carbs100: toNumeric(food.carbs100),
    fat100: toNumeric(food.fat100),
    pieceSize: toNumeric(food.pieceSize),
    pieceLabel: food.pieceLabel,
    defaultUnit: food.defaultUnit,
    cookedWeightG: null,
    servings: null,
  };
}
