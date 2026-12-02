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

/** The foods of the shared recipe test vectors (oats g, milk ml, egg with a 60 g piece). */
export async function seedVectorFoods(app: INestApplication, user: UserRow) {
  const oats = await seedFood(app, user, {
    name: 'Oats',
    calories100: 379,
    protein100: 13.2,
    carbs100: 67.7,
    fat100: 6.5,
    pieceSize: null,
    pieceLabel: null,
    defaultUnit: 'g',
  });
  const milk = await seedFood(app, user, {
    name: 'Milk',
    baseUnit: 'ml',
    calories100: 64,
    protein100: 3.4,
    carbs100: 4.8,
    fat100: 3.6,
    pieceSize: null,
    pieceLabel: null,
    defaultUnit: 'ml',
  });
  const egg = await seedFood(app, user);
  return { oats, milk, egg };
}

/** The oatmeal of the test vectors: 80 g oats, 250 ml milk, 1 egg; 2 servings. */
export function oatmealRequest(
  foods: Awaited<ReturnType<typeof seedVectorFoods>>,
  overrides: Record<string, unknown> = {},
) {
  return {
    kind: 'RECIPE',
    name: 'Morning oatmeal',
    cookedWeightG: 420,
    servings: 2,
    ingredients: [
      { foodId: foods.oats.id, quantity: 80, unit: 'g' },
      { foodId: foods.milk.id, quantity: 250, unit: 'ml' },
      { foodId: foods.egg.id, quantity: 1, unit: 'piece' },
    ],
    ...overrides,
  };
}
