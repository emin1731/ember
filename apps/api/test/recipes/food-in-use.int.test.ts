import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { EGG, oatmealRequest, seedVectorFoods } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';

/** Spec §3.2: while recipes use a food, it cannot change in ways that would break them. */
let app: NestExpressApplication;
let pool: pg.Pool;
let cookie: string;
let foods: Awaited<ReturnType<typeof seedVectorFoods>>;

const putEgg = (changes: object) =>
  api(app).put(`/foods/${foods.egg.id}`, { ...EGG, ...changes }, cookie);
const NO_PIECE = { pieceSize: null, pieceLabel: null, defaultUnit: 'g' };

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
  const user = await seedUser(app);
  cookie = await sessionCookieFor(app, user.id);
  foods = await seedVectorFoods(app, user);
});

describe('foods used in recipes', () => {
  it('cannot change their base unit; the error lists every recipe, archived ones too', async () => {
    const oatmeal = (await api(app).post('/foods', oatmealRequest(foods), cookie).expect(201)).body;
    const omelette = (
      await api(app)
        .post(
          '/foods',
          oatmealRequest(foods, {
            name: 'Omelette',
            ingredients: [{ foodId: foods.egg.id, quantity: 120, unit: 'g' }],
          }),
          cookie,
        )
        .expect(201)
    ).body;
    await api(app).delete(`/foods/${omelette.id}`, undefined, cookie).expect(204);

    const res = await putEgg({ baseUnit: 'ml', ...NO_PIECE, defaultUnit: 'ml' }).expect(409);
    expect(res.body).toMatchObject({
      type: '/problems/food-in-use',
      detail: 'Recipes use this food, so its unit cannot change.',
      recipes: [
        { id: oatmeal.id, name: 'Morning oatmeal' },
        { id: omelette.id, name: 'Omelette' },
      ],
    });
  });

  it('cannot lose a piece size that a recipe uses in pieces', async () => {
    await api(app).post('/foods', oatmealRequest(foods), cookie).expect(201); // 1 egg (piece)
    const res = await putEgg(NO_PIECE).expect(409);
    expect(res.body.detail).toBe(
      'Recipes use this food in pieces, so its piece size cannot be removed.',
    );
  });

  it('can lose its piece size when recipes only use grams', async () => {
    await api(app)
      .post(
        '/foods',
        oatmealRequest(foods, {
          ingredients: [{ foodId: foods.egg.id, quantity: 120, unit: 'g' }],
        }),
        cookie,
      )
      .expect(201);
    await putEgg(NO_PIECE).expect(200);
  });

  it('can change its values and piece size; the recipes recalculate', async () => {
    const oatmeal = (await api(app).post('/foods', oatmealRequest(foods), cookie).expect(201)).body;
    expect(oatmeal.computed.total.calories).toBe(549);
    await putEgg({ calories100: 200, pieceSize: 50 }).expect(200);
    const res = await api(app).get(`/foods/${oatmeal.id}`, cookie).expect(200);
    // The egg line is now 50 g at 200 kcal/100 g = 100 kcal instead of 85.8.
    expect(res.body.computed.total.calories).toBe(563.2);
  });
});
