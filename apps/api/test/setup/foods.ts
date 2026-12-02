import type { INestApplication } from '@nestjs/common';
import { foodRequestSchema, type FoodRequestInput, type FoodResponse } from '@ember/shared';
import type pg from 'pg';
import type { AuthUser } from '../../src/auth/auth.types.js';
import { FoodsService } from '../../src/foods/foods.service.js';
import type { UserRow } from '../../src/users/users.repository.js';

export const EGG: FoodRequestInput = {
  kind: 'FOOD',
  name: 'Egg',
  baseUnit: 'g',
  calories100: 143,
  protein100: 12.6,
  carbs100: 0.7,
  fat100: 9.5,
  pieceSize: 60,
  pieceLabel: 'egg',
  defaultUnit: 'piece',
};

export const asAuthUser = (user: UserRow): AuthUser => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  timezone: user.timezone,
  emailVerified: user.emailVerified,
});

/** Creates a food through the service (validated and normalized like an API request). */
export function seedFood(
  app: INestApplication,
  user: UserRow,
  overrides: Partial<FoodRequestInput> = {},
): Promise<FoodResponse> {
  return app
    .get(FoodsService)
    .create(asAuthUser(user), foodRequestSchema.parse({ ...EGG, ...overrides }));
}

/** Recipes have no API before M6: insert one with SQL, using the given foods as ingredients. */
export async function seedRecipe(
  pool: pg.Pool,
  userId: string,
  name: string,
  ingredients: { foodId: string; quantity: number; unit: 'g' | 'ml' | 'piece' }[],
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO foods (user_id, kind, name, base_unit, default_unit, servings)
     VALUES ($1, 'RECIPE', $2, 'g', 'serving', 2) RETURNING id`,
    [userId, name],
  );
  const recipeId = rows[0]!.id;
  for (const [position, i] of ingredients.entries()) {
    await pool.query(
      `INSERT INTO recipe_ingredients (recipe_id, food_id, quantity, unit, position) VALUES ($1, $2, $3, $4, $5)`,
      [recipeId, i.foodId, i.quantity, i.unit, position],
    );
  }
  return recipeId;
}
