import type { NestExpressApplication } from '@nestjs/platform-express';
import { accountExportSchema, todayInTimeZone } from '@ember/shared';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountController } from '../../src/account/account.controller.js';
import { LIMIT_RULES, RATE_LIMIT_RULES } from '../../src/rate-limit/rate-limit.js';
import type { UserRow } from '../../src/users/users.repository.js';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { oatmealRequest, seedFood, seedVectorFoods } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;

const GOAL = { calories: 2000, protein: 140, carbs: 200, fat: 70 };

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
});

async function seedEverything(c = cookie, u = user) {
  const foods = await seedVectorFoods(app, u);
  const recipe = (await api(app).post('/foods', oatmealRequest(foods), c).expect(201)).body;
  const bread = await seedFood(app, u, {
    name: 'Old bread',
    pieceSize: null,
    pieceLabel: null,
    defaultUnit: 'g',
  });
  await api(app).delete(`/foods/${bread.id}`, undefined, c).expect(204);
  const log = (body: object) => api(app).post('/entries', body, c).expect(201);
  await log({
    date: '2026-11-02',
    meal: 'DINNER',
    foodId: foods.egg.id,
    quantity: 2,
    unit: 'piece',
  });
  await log({
    date: '2026-11-02',
    meal: 'BREAKFAST',
    foodId: recipe.id,
    quantity: 1,
    unit: 'serving',
  });
  await api(app)
    .post('/entries/quick', { date: '2026-11-01', meal: 'SNACKS', name: 'Cake', calories: 350 }, c)
    .expect(201);
  await api(app)
    .put('/goals', { ...GOAL, effectiveFrom: '2026-11-01' }, c)
    .expect(200);
  await api(app)
    .put('/goals', { ...GOAL, calories: 1800, effectiveFrom: '2026-06-01' }, c)
    .expect(200);
  return { foods, recipe, bread };
}

describe('GET /api/account/export', () => {
  it('downloads everything stored about the user', async () => {
    const { foods, recipe, bread } = await seedEverything();
    const res = await api(app).get('/account/export', cookie).expect(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="ember-account-${todayInTimeZone('UTC')}.json"`,
    );
    expect(res.headers['cache-control']).toBe('no-store');

    const data = accountExportSchema.parse(res.body);
    expect(data).toMatchObject({ format: 'ember-account', version: 1 });
    expect(data.profile).toEqual({
      email: user.email,
      displayName: user.displayName,
      timezone: 'UTC',
      emailVerified: true,
      createdAt: user.createdAt.toISOString(),
    });

    // Foods, archived ones included.
    expect(data.foods.map((f) => f.name)).toEqual(['Egg', 'Milk', 'Oats', 'Old bread']);
    expect(data.foods.find((f) => f.id === bread.id)!.archivedAt).not.toBeNull();
    expect(data.foods.find((f) => f.id === foods.egg.id)).toMatchObject({
      baseUnit: 'g',
      per100: { calories: 143, protein: 12.6, carbs: 0.7, fat: 9.5 },
      pieceSize: 60,
      pieceLabel: 'egg',
      defaultUnit: 'piece',
      archivedAt: null,
    });

    // Recipes with their ingredients.
    expect(data.recipes).toEqual([
      expect.objectContaining({
        id: recipe.id,
        name: 'Morning oatmeal',
        servings: 2,
        cookedWeightG: 420,
        defaultUnit: 'serving',
        ingredients: [
          { foodId: foods.oats.id, foodName: 'Oats', quantity: 80, unit: 'g' },
          { foodId: foods.milk.id, foodName: 'Milk', quantity: 250, unit: 'ml' },
          { foodId: foods.egg.id, foodName: 'Egg', quantity: 1, unit: 'piece' },
        ],
      }),
    ]);

    // Entries by date, meal and position, with their snapshots.
    expect(data.entries.map((e) => [e.date, e.meal, e.name])).toEqual([
      ['2026-11-01', 'SNACKS', 'Cake'],
      ['2026-11-02', 'BREAKFAST', 'Morning oatmeal'],
      ['2026-11-02', 'DINNER', 'Egg'],
    ]);
    expect(data.entries[0]).toMatchObject({ entryType: 'QUICK', snapshot: null, quantity: null });
    expect(data.entries[0]!.totals).toEqual({ calories: 350, protein: 0, carbs: 0, fat: 0 });
    expect(data.entries[1]).toMatchObject({
      entryType: 'RECIPE',
      quantity: 1,
      unit: 'serving',
      baseAmount: 210,
      snapshot: { baseUnit: 'g', servingSize: 210, pieceSize: null },
      totals: { calories: 274.5 },
    });
    expect(data.entries[2]).toMatchObject({
      entryType: 'FOOD',
      foodId: foods.egg.id,
      quantity: 2,
      unit: 'piece',
      baseAmount: 120,
      snapshot: { per100: { calories: 143 }, pieceSize: 60, pieceLabel: 'egg', servingSize: null },
      totals: { calories: 171.6 },
    });

    // Goals, oldest first.
    expect(data.goals).toEqual([
      expect.objectContaining({ effectiveFrom: '2026-06-01', calories: 1800 }),
      expect.objectContaining({ effectiveFrom: '2026-11-01', calories: 2000, protein: 140 }),
    ]);
  });

  it('leaves out security data', async () => {
    const res = await api(app).get('/account/export', cookie).expect(200);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain(user.passwordHash);
    expect(text).not.toMatch(/password|token|session/i);
    expect(Object.keys(res.body).sort()).toEqual(
      ['entries', 'exportedAt', 'foods', 'format', 'goals', 'profile', 'recipes', 'version'].sort(),
    );
  });

  it('contains only the user’s own data', async () => {
    const other = await seedUser(app, { email: 'other@example.com' });
    await seedEverything(await sessionCookieFor(app, other.id), other);
    const res = await api(app).get('/account/export', cookie).expect(200);
    expect(res.body).toMatchObject({ foods: [], recipes: [], entries: [], goals: [] });
    expect(res.body.profile.email).toBe(user.email);
  });

  it('names the file with today in the user’s timezone', async () => {
    await pool.query(`UPDATE users SET timezone = 'Pacific/Kiritimati' WHERE id = $1`, [user.id]);
    cookie = await sessionCookieFor(app, user.id);
    const res = await api(app).get('/account/export', cookie).expect(200);
    expect(res.headers['content-disposition']).toContain(
      `ember-account-${todayInTimeZone('Pacific/Kiritimati')}.json`,
    );
  });

  it('is rate limited per user (5 per hour) and needs a session', async () => {
    expect(Reflect.getMetadata(RATE_LIMIT_RULES, AccountController.prototype.export)).toEqual(
      LIMIT_RULES.accountExport,
    );
    expect(LIMIT_RULES.accountExport).toEqual([
      expect.objectContaining({ limit: 5, windowMs: 3_600_000 }),
    ]);
    await api(app).get('/account/export').expect(401);
  });
});
