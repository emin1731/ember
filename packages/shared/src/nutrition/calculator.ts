import { Decimal } from 'decimal.js';
import { roundHalfUp } from '../rounding.js';
import type {
  Loggable,
  Nutrients,
  NumberLike,
  RecipeComputation,
  RecipeInput,
  Unit,
} from './types.js';

/**
 * Nutrition math (spec §4). All arithmetic uses decimal.js; nothing is rounded until a value is
 * stored or displayed (`toStored`). The API uses this to compute stored values, the web app only
 * for previews, so both always agree.
 */

const HUNDRED = new Decimal(100);

export class UnitNotAllowedError extends Error {
  constructor(unit: string) {
    super(`Unit "${unit}" is not allowed for this item`);
    this.name = 'UnitNotAllowedError';
  }
}

const dec = (value: NumberLike) => new Decimal(value);

function mapNutrients<T, U>(n: Nutrients<T>, fn: (value: T) => U): Nutrients<U> {
  return { calories: fn(n.calories), protein: fn(n.protein), carbs: fn(n.carbs), fat: fn(n.fat) };
}

/** Units an item can be logged in: a food's base unit (+ piece with a piece size); recipes g or serving. */
export function allowedUnits(item: Loggable): Unit[] {
  if (item.kind === 'RECIPE') return ['g', 'serving'];
  return item.pieceSize != null ? [item.baseUnit, 'piece'] : [item.baseUnit];
}

/** Step 1: the logged quantity as an amount in the base unit (g or ml). */
export function baseAmount(item: Loggable, quantity: NumberLike, unit: Unit): Decimal {
  const q = dec(quantity);
  if (!q.isFinite() || q.lte(0)) throw new RangeError('Quantity must be greater than 0');
  if (!allowedUnits(item).includes(unit)) throw new UnitNotAllowedError(unit);

  if (unit === 'piece') return q.times(dec((item as { pieceSize: NumberLike }).pieceSize));
  if (unit === 'serving') return q.times(dec((item as { servingSize: NumberLike }).servingSize));
  return q;
}

/** Step 2: nutrients for an amount, from per-100 values. */
export function scale(per100: Nutrients<NumberLike>, amount: NumberLike): Nutrients {
  const factor = dec(amount).dividedBy(HUNDRED);
  return mapNutrients(per100, (v) => dec(v).times(factor));
}

/** Nutrients of a logged quantity (steps 1 and 2). */
export function nutrientsFor(item: Loggable, quantity: NumberLike, unit: Unit): Nutrients {
  return scale(item.per100, baseAmount(item, quantity, unit));
}

/** 4 kcal per g of protein and carbs, 9 per g of fat. A hint and fallback only. */
export function caloriesFromMacros(
  protein: NumberLike,
  carbs: NumberLike,
  fat: NumberLike,
): Decimal {
  return dec(protein).plus(dec(carbs)).times(4).plus(dec(fat).times(9));
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  const zero = new Decimal(0);
  return list.reduce<Nutrients>(
    (acc, n) => ({
      calories: acc.calories.plus(n.calories),
      protein: acc.protein.plus(n.protein),
      carbs: acc.carbs.plus(n.carbs),
      fat: acc.fat.plus(n.fat),
    }),
    { calories: zero, protein: zero, carbs: zero, fat: zero },
  );
}

/**
 * A recipe's values, computed from its current ingredient foods (spec §4). The automatic cooked
 * weight is the sum of the ingredient amounts, counting 1 ml as 1 g.
 */
export function computeRecipe(recipe: RecipeInput): RecipeComputation {
  if (recipe.ingredients.length === 0) throw new RangeError('A recipe needs ingredients');
  const servings = dec(recipe.servings);
  if (servings.lte(0)) throw new RangeError('Servings must be greater than 0');

  const parts = recipe.ingredients.map(({ food, quantity, unit }) => {
    const amount = baseAmount(food, quantity, unit);
    return { amount, nutrients: scale(food.per100, amount) };
  });
  const total = sumNutrients(parts.map((p) => p.nutrients));
  const automatic = parts.reduce((sum, p) => sum.plus(p.amount), new Decimal(0));

  const cookedWeightAuto = recipe.cookedWeightG == null;
  const cookedWeightG = cookedWeightAuto ? automatic : dec(recipe.cookedWeightG!);
  if (cookedWeightG.lte(0)) throw new RangeError('Cooked weight must be greater than 0');

  return {
    cookedWeightG,
    cookedWeightAuto,
    servingSize: cookedWeightG.dividedBy(servings),
    per100: mapNutrients(total, (v) => v.dividedBy(cookedWeightG).times(HUNDRED)),
    perServing: mapNutrients(total, (v) => v.dividedBy(servings)),
    total,
  };
}

/**
 * Sums values that are already stored (entry totals) and rounds the result for storage. Day and
 * meal totals are sums of stored entry totals, so a total always equals the sum of its rows.
 */
export function sumStored(list: Nutrients<NumberLike>[]): Nutrients<number> {
  return toStored(sumNutrients(list.map((n) => mapNutrients(n, dec))));
}

/**
 * Rounds recipe values (per 100 g, serving size) to 6 decimals: precise enough that logging and
 * re-calculating from an entry's snapshot reproduce the hand-calculated totals.
 */
export function toPrecise(n: Nutrients<NumberLike>): Nutrients<number> {
  return mapNutrients(n, (v) => roundHalfUp(dec(v), 6));
}

/** Rounds for storage: 2 decimals, half-up (spec §4). */
export function toStored(n: Nutrients<NumberLike>): Nutrients<number> {
  return mapNutrients(n, (v) => roundHalfUp(dec(v), 2));
}
