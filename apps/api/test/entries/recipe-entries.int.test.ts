import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { oatmealRequest, seedVectorFoods } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor, TEST_PASSWORD } from '../setup/users.js';
import type { UserRow } from '../../src/users/users.repository.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;
let foods: Awaited<ReturnType<typeof seedVectorFoods>>;
const DATE = '2026-12-02';

const createRecipe = async (overrides: Record<string, unknown> = {}) =>
  (await api(app).post('/foods', oatmealRequest(foods, overrides), cookie).expect(201)).body;
const log = (foodId: string, quantity: number, unit: string) =>
  api(app).post('/entries', { date: DATE, meal: 'BREAKFAST', foodId, quantity, unit }, cookie);
const OATS_400 = {
  kind: 'FOOD',
  name: 'Oats',
  baseUnit: 'g',
  calories100: 400,
  protein100: 13.2,
  carbs100: 67.7,
  fat100: 6.5,
};

beforeAll(async () => {
  app = await createTestApp();
  pool = testPool();
});
afterAll(async () => {
  await pool.end();
  await app.close();
});
beforeEach(async () => {
  await truncateAll(pool);
  user = await seedUser(app);
  cookie = await sessionCookieFor(app, user.id);
  foods = await seedVectorFoods(app, user);
});

describe('logging recipes', () => {
  it('logs 1 serving as the hand-calculated value (cooked weight ÷ servings)', async () => {
    const recipe = await createRecipe();
    const res = await log(recipe.id, 1, 'serving').expect(201);
    expect(res.body).toMatchObject({
      entryType: 'RECIPE',
      foodId: recipe.id,
      name: 'Morning oatmeal',
      quantity: 1,
      unit: 'serving',
      baseAmount: 210,
      units: ['g', 'serving'],
      calories: 274.5,
      protein: 13.31,
      carbs: 33.29,
      fat: 9.95,
      snapshot: { baseUnit: 'g', pieceSize: null, servingSize: 210 },
    });
    expect(res.body.snapshot.per100.calories).toBe(130.714286);
  });

  it('gives the same values after editing the entry back and forth', async () => {
    const recipe = await createRecipe();
    const entry = (await log(recipe.id, 1, 'serving').expect(201)).body;
    await api(app).patch(`/entries/${entry.id}`, { quantity: 2 }, cookie).expect(200);
    const back = await api(app).patch(`/entries/${entry.id}`, { quantity: 1 }, cookie).expect(200);
    expect(back.body).toMatchObject({ calories: 274.5, protein: 13.31, carbs: 33.29, fat: 9.95 });
    const grams = await api(app)
      .patch(`/entries/${entry.id}`, { quantity: 105, unit: 'g' }, cookie)
      .expect(200);
    expect(grams.body.calories).toBe(137.25); // half a serving
  });

  it('logs by grams too', async () => {
    const recipe = await createRecipe();
    const res = await log(recipe.id, 100, 'g').expect(201);
    expect(res.body).toMatchObject({ baseAmount: 100, calories: 130.71 });
    await log(recipe.id, 1, 'piece').expect(400);
  });

  it('keeps old entries when an ingredient changes; new entries use the new values', async () => {
    const recipe = await createRecipe({ cookedWeightG: null }); // automatic weight: 390 g
    const before = (await log(recipe.id, 1, 'serving').expect(201)).body;
    expect(before).toMatchObject({ baseAmount: 195, calories: 274.5 });

    await api(app).put(`/foods/${foods.oats.id}`, OATS_400, cookie).expect(200);
    const after = (await log(recipe.id, 1, 'serving').expect(201)).body;
    expect(after.calories).toBe(282.9); // (549 + 16.8) / 2

    const day = await api(app).get(`/entries/day/${DATE}`, cookie).expect(200);
    expect(day.body.meals[0].entries.map((e: { calories: number }) => e.calories)).toEqual([
      274.5, 282.9,
    ]);
  });

  it('refuses archived recipes and marks used recipes as recent', async () => {
    const recipe = await createRecipe();
    await log(recipe.id, 1, 'serving').expect(201);
    const recent = await api(app).get('/foods/recent', cookie).expect(200);
    expect(recent.body.items[0]).toMatchObject({
      name: 'Morning oatmeal',
      recipe: { servingSize: 210 },
    });

    await api(app).delete(`/foods/${recipe.id}`, undefined, cookie).expect(204);
    await log(recipe.id, 1, 'serving').expect(409);
  });

  it('copies recipe entries with their snapshots', async () => {
    const recipe = await createRecipe();
    await log(recipe.id, 1, 'serving').expect(201);
    await api(app)
      .post('/entries/copy', { fromDate: DATE, toDate: '2026-12-03' }, cookie)
      .expect(201);
    const day = await api(app).get('/entries/day/2026-12-03', cookie).expect(200);
    expect(day.body.totals.calories).toBe(274.5);
  });
});

describe('account deletion with recipes', () => {
  it('removes recipes, their ingredients and recipe entries', async () => {
    const recipe = await createRecipe();
    await log(recipe.id, 1, 'serving').expect(201);
    await api(app).delete('/account', { password: TEST_PASSWORD }, cookie).expect(204);
    for (const table of ['users', 'foods', 'recipe_ingredients', 'food_entries']) {
      const { rows } = await pool.query<{ n: string }>(`SELECT count(*) AS n FROM ${table}`);
      expect(rows[0]!.n, table).toBe('0');
    }
  });
});
