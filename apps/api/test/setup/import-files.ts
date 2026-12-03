/** Items in the food import format (spec §7). */
export const YOGURT = {
  name: 'Greek yogurt 2%',
  per: '100g',
  calories: 73,
  protein: 10,
  carbs: 3.6,
  fat: 2,
};

export const EGG = {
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

export const importFile = (...foods: unknown[]) => ({ version: 1, foods });
