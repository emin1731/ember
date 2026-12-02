import type { DayResponse, EntryResponse, FoodResponse } from '@ember/shared';

export const ZERO = { calories: 0, protein: 0, carbs: 0, fat: 0 };

export const EGG_FOOD: FoodResponse = {
  id: '0193a5c2-0000-7000-8000-0000000000f1',
  kind: 'FOOD',
  name: 'Egg',
  note: null,
  baseUnit: 'g',
  calories100: 143,
  protein100: 12.6,
  carbs100: 0.7,
  fat100: 9.5,
  pieceSize: 60,
  pieceLabel: 'egg',
  defaultUnit: 'piece',
  archived: false,
  recipe: null,
  lastUsedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

export function emptyDay(date = '2026-12-02'): DayResponse {
  return {
    date,
    meals: (['BREAKFAST', 'LUNCH', 'DINNER', 'SNACKS'] as const).map((meal) => ({
      meal,
      entries: [],
      totals: ZERO,
    })),
    totals: ZERO,
    goal: null,
  };
}

export function eggEntry(overrides: Partial<EntryResponse> = {}): EntryResponse {
  return {
    id: '0193a5c2-0000-7000-8000-0000000000e1',
    entryType: 'FOOD',
    foodId: EGG_FOOD.id,
    name: 'Egg',
    meal: 'BREAKFAST',
    date: '2026-12-02',
    position: 0,
    quantity: 2,
    unit: 'piece',
    pieceLabel: 'egg',
    baseAmount: 120,
    units: ['g', 'piece'],
    snapshot: {
      baseUnit: 'g',
      per100: { calories: 143, protein: 12.6, carbs: 0.7, fat: 9.5 },
      pieceSize: 60,
      servingSize: null,
    },
    calories: 171.6,
    protein: 15.12,
    carbs: 0.84,
    fat: 11.4,
    ...overrides,
  };
}

/** The vector oatmeal as the API lists it: per 100 g with 6 decimals, 210 g servings. */
export const OATMEAL_RECIPE: FoodResponse = {
  ...EGG_FOOD,
  id: '0193a5c2-0000-7000-8000-0000000000c1',
  kind: 'RECIPE',
  name: 'Morning oatmeal',
  calories100: 130.714286,
  protein100: 6.338095,
  carbs100: 15.852381,
  fat100: 4.738095,
  pieceSize: null,
  pieceLabel: null,
  defaultUnit: 'serving',
  recipe: { servings: 2, servingSize: 210, cookedWeightG: 420, cookedWeightAuto: false },
};
