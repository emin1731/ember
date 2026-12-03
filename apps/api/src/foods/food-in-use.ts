import type { RecipeUsage } from './foods.repository.js';

interface UnitFields {
  baseUnit: 'g' | 'ml';
  pieceSize: string | number | null;
}

export type RiskyChange = 'baseUnit' | 'pieceRemoved';

/** A change that recipes using the food may not survive (spec §3.2), or null. */
export function riskyChange(existing: UnitFields, next: UnitFields): RiskyChange | null {
  if (existing.baseUnit !== next.baseUnit) return 'baseUnit';
  if (existing.pieceSize !== null && next.pieceSize === null) return 'pieceRemoved';
  return null;
}

export interface FoodInUseConflict {
  message: string;
  recipes: { id: string; name: string }[];
}

/**
 * While recipes use a food, its base unit cannot change, and its piece size cannot be removed if
 * any recipe uses it in pieces. Returns the recipes that block the change, or null if none do.
 */
export function foodInUseConflict(
  change: RiskyChange | null,
  recipes: RecipeUsage[],
): FoodInUseConflict | null {
  if (change === null) return null;
  const blocking = change === 'baseUnit' ? recipes : recipes.filter((r) => r.usesPiece);
  if (blocking.length === 0) return null;
  return {
    message:
      change === 'baseUnit'
        ? 'Recipes use this food, so its unit cannot change.'
        : 'Recipes use this food in pieces, so its piece size cannot be removed.',
    recipes: blocking.map(({ id, name }) => ({ id, name })),
  };
}
