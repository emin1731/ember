import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import vectors from '../../../../packages/shared/src/nutrition/test-vectors.json' with { type: 'json' };
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { EGG, oatmealRequest, seedFood, seedVectorFoods } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';
import type { UserRow } from '../../src/users/users.repository.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;
let foods: Awaited<ReturnType<typeof seedVectorFoods>>;

const create = (body: object, c = cookie) => api(app).post('/foods', body, c);
const [weighed, automatic] = vectors.recipes;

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

describe('creating and computing recipes', () => {
  it('computes a weighed recipe like the hand-calculated vector', async () => {
    const res = await create(oatmealRequest(foods)).expect(201);
    expect(res.body).toMatchObject({
      kind: 'RECIPE',
      name: 'Morning oatmeal',
      baseUnit: 'g',
      defaultUnit: 'serving',
      cookedWeightInput: 420,
      recipe: { servings: 2, servingSize: 210, cookedWeightG: 420, cookedWeightAuto: false },
      computed: {
        cookedWeightG: 420,
        cookedWeightAuto: false,
        servingSize: 210,
        total: weighed!.expected.total,
        perServing: weighed!.expected.perServing,
      },
    });
    // Per 100 g keeps 6 decimals (130.714286), which rounds to the vector's 130.71.
    expect(res.body.computed.per100.calories).toBe(130.714286);
    expect(res.body.calories100).toBe(130.714286);
    expect(
      res.body.ingredients.map((i: { name: string; quantity: number; unit: string }) => [
        i.name,
        i.quantity,
        i.unit,
      ]),
    ).toEqual([
      ['Oats', 80, 'g'],
      ['Milk', 250, 'ml'],
      ['Egg', 1, 'piece'],
    ]);
  });

  it('uses the sum of ingredient amounts (ml as g) when no weight is given', async () => {
    const res = await create(oatmealRequest(foods, { cookedWeightG: null })).expect(201);
    expect(res.body.computed).toMatchObject({
      cookedWeightG: automatic!.expected.cookedWeightG,
      cookedWeightAuto: true,
      servingSize: automatic!.expected.servingSize,
      perServing: automatic!.expected.perServing,
    });
    expect(res.body.cookedWeightInput).toBeNull();
  });

  it('recalculates live when an ingredient food changes', async () => {
    const recipe = (await create(oatmealRequest(foods)).expect(201)).body;
    await api(app)
      .put(
        `/foods/${foods.oats.id}`,
        {
          ...EGG,
          name: 'Oats',
          calories100: 400,
          pieceSize: null,
          pieceLabel: null,
          defaultUnit: 'g',
          protein100: 13.2,
          carbs100: 67.7,
          fat100: 6.5,
        },
        cookie,
      )
      .expect(200);
    const res = await api(app).get(`/foods/${recipe.id}`, cookie).expect(200);
    expect(res.body.computed.total.calories).toBe(565.8); // 549 + 80 g × 0.21 kcal more per g
  });

  it('allows the same food twice', async () => {
    const res = await create(
      oatmealRequest(foods, {
        ingredients: [
          { foodId: foods.egg.id, quantity: 1, unit: 'piece' },
          { foodId: foods.egg.id, quantity: 30, unit: 'g' },
        ],
        cookedWeightG: null,
      }),
    ).expect(201);
    expect(res.body.computed.cookedWeightG).toBe(90);
  });
});

describe('recipe rules', () => {
  const fieldsOf = (res: { body: { errors: { field: string }[] } }) =>
    res.body.errors.map((e) => e.field);

  it('checks units against each ingredient food', async () => {
    const res = await create(
      oatmealRequest(foods, {
        ingredients: [
          { foodId: foods.oats.id, quantity: 1, unit: 'piece' },
          { foodId: foods.milk.id, quantity: 100, unit: 'g' },
          { foodId: foods.egg.id, quantity: 1, unit: 'piece' },
        ],
      }),
    ).expect(400);
    expect(fieldsOf(res)).toEqual(['ingredients.0.unit', 'ingredients.1.unit']);
  });

  it('refuses recipes as ingredients (no nesting)', async () => {
    const inner = (await create(oatmealRequest(foods)).expect(201)).body;
    const res = await create(
      oatmealRequest(foods, {
        name: 'Nested',
        ingredients: [{ foodId: inner.id, quantity: 100, unit: 'g' }],
      }),
    ).expect(400);
    expect(fieldsOf(res)).toEqual(['ingredients.0.foodId']);
  });

  it('refuses newly added archived foods but keeps ones already in the recipe', async () => {
    const recipe = (await create(oatmealRequest(foods)).expect(201)).body;
    await api(app).delete(`/foods/${foods.milk.id}`, undefined, cookie).expect(204);

    // Kept (and its quantity changed) on edit…
    const edited = oatmealRequest(foods);
    (edited.ingredients as { quantity: number }[])[1]!.quantity = 300;
    const res = await api(app).put(`/foods/${recipe.id}`, edited, cookie).expect(200);
    expect(res.body.ingredients[1]).toMatchObject({ name: 'Milk', archived: true, quantity: 300 });

    // …but not added to another recipe.
    const other = await create(oatmealRequest(foods, { name: 'Another' })).expect(400);
    expect(other.body.errors[0]).toEqual({
      field: 'ingredients.1.foodId',
      message: 'Milk is archived',
    });
  });

  it('validates counts, servings and weights', async () => {
    expect(fieldsOf(await create(oatmealRequest(foods, { ingredients: [] })).expect(400))).toEqual([
      'ingredients',
    ]);
    expect(fieldsOf(await create(oatmealRequest(foods, { servings: 0 })).expect(400))).toEqual([
      'servings',
    ]);
    expect(
      fieldsOf(await create(oatmealRequest(foods, { cookedWeightG: -5 })).expect(400)),
    ).toEqual(['cookedWeightG']);
  });

  it('shares names with foods and keeps the kind', async () => {
    await create(oatmealRequest(foods, { name: 'egg' })).expect(409);
    const recipe = (await create(oatmealRequest(foods)).expect(201)).body;
    await api(app)
      .put(`/foods/${recipe.id}`, { ...EGG, name: 'Morning oatmeal' }, cookie)
      .expect(400);
    await api(app)
      .put(`/foods/${foods.egg.id}`, oatmealRequest(foods, { name: 'Egg' }), cookie)
      .expect(400);
  });
});

describe('recipes in lists', () => {
  it('lists recipes with computed values per 100 g and their serving', async () => {
    await create(oatmealRequest(foods)).expect(201);
    const res = await api(app).get('/foods?kind=RECIPE', cookie).expect(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      name: 'Morning oatmeal',
      calories100: 130.714286,
      recipe: { servings: 2, servingSize: 210, cookedWeightAuto: false },
    });
    const all = await api(app).get('/foods?q=oat', cookie).expect(200);
    expect(all.body.items.map((i: { name: string }) => i.name)).toEqual([
      'Morning oatmeal',
      'Oats',
    ]);
    expect(all.body.items[1].recipe).toBeNull();
  });

  it('archives and restores recipes like foods', async () => {
    const recipe = (await create(oatmealRequest(foods)).expect(201)).body;
    await api(app).delete(`/foods/${recipe.id}`, undefined, cookie).expect(204);
    const restored = await api(app).post(`/foods/${recipe.id}/restore`, {}, cookie).expect(200);
    expect(restored.body).toMatchObject({ archived: false, calories100: 130.714286 });
  });
});

describe('recipe isolation', () => {
  it("404s on another user's food as an ingredient, and on their recipes", async () => {
    const other = await seedUser(app);
    const theirCookie = await sessionCookieFor(app, other.id);
    const theirEgg = await seedFood(app, other);

    const res = await create(
      oatmealRequest(foods, { ingredients: [{ foodId: theirEgg.id, quantity: 1, unit: 'piece' }] }),
    ).expect(404);
    expect(res.body.type).toBe('/problems/not-found');

    const mine = (await create(oatmealRequest(foods)).expect(201)).body;
    await api(app).get(`/foods/${mine.id}`, theirCookie).expect(404);
    await api(app).put(`/foods/${mine.id}`, oatmealRequest(foods), theirCookie).expect(404);
    await api(app).delete(`/foods/${mine.id}`, undefined, theirCookie).expect(404);
  });
});

describe('entry snapshot precision (migration 0001)', () => {
  it('stores 6 decimals for per-100 and serving-size snapshots', async () => {
    const { rows } = await pool.query(
      `SELECT column_name, numeric_precision, numeric_scale FROM information_schema.columns
       WHERE table_name = 'food_entries' AND column_name IN ('calories_100','protein_100','carbs_100','fat_100','serving_size')
       ORDER BY column_name`,
    );
    expect(rows).toHaveLength(5);
    for (const row of rows) expect([row.numeric_precision, row.numeric_scale]).toEqual([14, 6]);
  });
});
