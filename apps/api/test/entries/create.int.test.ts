import type { NestExpressApplication } from '@nestjs/platform-express';
import { addDays, LIMITS, roundHalfUp, todayInTimeZone } from '@ember/shared';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import vectors from '../../../../packages/shared/src/nutrition/test-vectors.json' with { type: 'json' };
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { seedFood, seedRecipe } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';
import type { UserRow } from '../../src/users/users.repository.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;
const DATE = '2026-12-02';

const log = (body: object) =>
  api(app).post('/entries', { date: DATE, meal: 'BREAKFAST', ...body }, cookie);
const quick = (body: object) =>
  api(app).post(
    '/entries/quick',
    { date: DATE, meal: 'SNACKS', name: 'Cake', calories: 350, ...body },
    cookie,
  );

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

describe('POST /api/entries', () => {
  it('logs 2 eggs by the piece as exactly 171.6 kcal with a snapshot', async () => {
    const egg = await seedFood(app, user);
    const res = await log({ foodId: egg.id, quantity: 2, unit: 'piece' }).expect(201);
    expect(res.body).toMatchObject({
      entryType: 'FOOD',
      foodId: egg.id,
      name: 'Egg',
      meal: 'BREAKFAST',
      date: DATE,
      position: 0,
      quantity: 2,
      unit: 'piece',
      pieceLabel: 'egg',
      baseAmount: 120,
      units: ['g', 'piece'],
      calories: 171.6,
      protein: 15.12,
      carbs: 0.84,
      fat: 11.4,
      snapshot: {
        baseUnit: 'g',
        per100: { calories: 143, protein: 12.6, carbs: 0.7, fat: 9.5 },
        pieceSize: 60,
        servingSize: null,
      },
    });
  });

  it('matches every logged test vector', async () => {
    const foods = vectors.foods as Record<string, Record<string, unknown>>;
    for (const v of vectors.logged) {
      const f = foods[v.food]!;
      const food = await seedFood(app, user, {
        name: `${v.food}-${v.name}`,
        baseUnit: f.baseUnit as 'g' | 'ml',
        calories100: (f.per100 as { calories: number }).calories,
        protein100: (f.per100 as { protein: number }).protein,
        carbs100: (f.per100 as { carbs: number }).carbs,
        fat100: (f.per100 as { fat: number }).fat,
        pieceSize: (f.pieceSize as number | undefined) ?? null,
        pieceLabel: null,
        defaultUnit: f.baseUnit as 'g' | 'ml',
      });
      const res = await log({ foodId: food.id, quantity: v.quantity, unit: v.unit }).expect(201);
      // base_amount is stored with 2 decimals; the totals come from the unrounded amount.
      expect(res.body, v.name).toMatchObject({
        baseAmount: roundHalfUp(v.baseAmount, 2),
        ...v.expected,
      });
    }
  });

  it('appends within the meal and marks the food as used', async () => {
    const egg = await seedFood(app, user);
    await log({ foodId: egg.id, quantity: 1, unit: 'piece' }).expect(201);
    const second = await log({ foodId: egg.id, quantity: 100, unit: 'g' }).expect(201);
    const lunch = await log({ foodId: egg.id, quantity: 1, unit: 'piece', meal: 'LUNCH' }).expect(
      201,
    );
    expect(second.body.position).toBe(1);
    expect(lunch.body.position).toBe(0);
    const { rows } = await pool.query('SELECT last_used_at FROM foods WHERE id = $1', [egg.id]);
    expect(rows[0].last_used_at).not.toBeNull();
  });

  it('rejects units the food does not allow, and amounts over 100 kg', async () => {
    const oats = await seedFood(app, user, {
      name: 'Oats',
      pieceSize: null,
      pieceLabel: null,
      defaultUnit: 'g',
    });
    const piece = await log({ foodId: oats.id, quantity: 1, unit: 'piece' }).expect(400);
    expect(piece.body.errors).toEqual([
      { field: 'unit', message: 'This unit is not available for this food' },
    ]);
    await log({ foodId: oats.id, quantity: 1, unit: 'ml' }).expect(400);

    const egg = await seedFood(app, user);
    const tooMuch = await log({ foodId: egg.id, quantity: 2000, unit: 'piece' }).expect(400);
    expect(tooMuch.body.errors[0].field).toBe('quantity');
  });

  it('refuses archived foods, and recipes without ingredients', async () => {
    const egg = await seedFood(app, user);
    await pool.query('UPDATE foods SET archived_at = now() WHERE id = $1', [egg.id]);
    const archived = await log({ foodId: egg.id, quantity: 1, unit: 'piece' }).expect(409);
    expect(archived.body.type).toBe('/problems/food-archived');

    // Only possible through SQL: the API requires at least one ingredient.
    const recipeId = await seedRecipe(pool, user.id, 'Empty', []);
    const empty = await log({ foodId: recipeId, quantity: 1, unit: 'serving' }).expect(400);
    expect(empty.body.errors[0].message).toBe('This recipe has no ingredients');
  });

  it("404s for an unknown or another user's food", async () => {
    const other = await seedUser(app);
    const theirs = await seedFood(app, other);
    await log({ foodId: theirs.id, quantity: 1, unit: 'piece' }).expect(404);
    await log({ foodId: '0193a5c2-0000-7000-8000-000000000000', quantity: 1, unit: 'g' }).expect(
      404,
    );
  });

  it('only accepts dates up to a year ahead in the user’s timezone', async () => {
    const egg = await seedFood(app, user);
    const today = todayInTimeZone('Pacific/Kiritimati');
    await pool.query(`UPDATE users SET timezone = 'Pacific/Kiritimati' WHERE id = $1`, [user.id]);
    cookie = await sessionCookieFor(app, user.id);

    await log({ foodId: egg.id, quantity: 1, unit: 'piece', date: addDays(today, 365) }).expect(
      201,
    );
    const late = await log({
      foodId: egg.id,
      quantity: 1,
      unit: 'piece',
      date: addDays(today, 366),
    }).expect(400);
    expect(late.body.errors[0].field).toBe('date');
    await log({ foodId: egg.id, quantity: 1, unit: 'piece', date: '1999-12-31' }).expect(400);
  });

  it(`allows ${LIMITS.entry.perDayMax} entries per day`, async () => {
    await pool.query(
      `INSERT INTO food_entries (user_id, log_date, meal, entry_type, name, calories, protein, carbs, fat, position)
       SELECT $1, $2, 'LUNCH', 'QUICK', 'x', 1, 0, 0, 0, n FROM generate_series(1, $3) AS n`,
      [user.id, DATE, LIMITS.entry.perDayMax - 1],
    );
    await quick({}).expect(201);
    const res = await quick({}).expect(409);
    expect(res.body.type).toBe('/problems/limit-reached');
    await quick({ date: '2026-12-03' }).expect(201);
  });
});

describe('POST /api/entries/quick', () => {
  it('logs calories with blank macros as 0', async () => {
    const res = await quick({ name: ' Birthday cake ', protein: null }).expect(201);
    expect(res.body).toMatchObject({
      entryType: 'QUICK',
      foodId: null,
      name: 'Birthday cake',
      calories: 350,
      protein: 0,
      carbs: 0,
      fat: 0,
      quantity: null,
      unit: null,
      units: [],
      snapshot: null,
    });
  });

  it('validates the label and calories', async () => {
    const res = await quick({ name: '', calories: 10_001 }).expect(400);
    expect(res.body.errors.map((e: { field: string }) => e.field).sort()).toEqual([
      'calories',
      'name',
    ]);
  });
});
