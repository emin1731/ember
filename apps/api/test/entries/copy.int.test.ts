import type { NestExpressApplication } from '@nestjs/platform-express';
import { LIMITS } from '@ember/shared';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { EGG, seedFood } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';
import type { UserRow } from '../../src/users/users.repository.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;
const FROM = '2026-12-01';
const TO = '2026-12-02';

const copy = (body: object) => api(app).post('/entries/copy', body, cookie);
const day = async (date: string) =>
  (await api(app).get(`/entries/day/${date}`, cookie).expect(200)).body;
const mealOf = async (date: string, meal: string) =>
  (await day(date)).meals.find((m: { meal: string }) => m.meal === meal);

/** Yesterday: 2 eggs + 100 g egg for breakfast, a quick snack. Today: 1 egg for breakfast. */
async function seedDays() {
  const egg = await seedFood(app, user);
  const log = (date: string, meal: string, quantity: number, unit = 'piece') =>
    api(app).post('/entries', { date, meal, foodId: egg.id, quantity, unit }, cookie).expect(201);
  await log(FROM, 'BREAKFAST', 2);
  await log(FROM, 'BREAKFAST', 100, 'g');
  await api(app)
    .post('/entries/quick', { date: FROM, meal: 'SNACKS', name: 'Cake', calories: 300 }, cookie)
    .expect(201);
  await log(TO, 'BREAKFAST', 1);
  return egg;
}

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

describe('POST /api/entries/copy', () => {
  it('copies a meal after the existing entries of the target meal', async () => {
    await seedDays();
    const res = await copy({ fromDate: FROM, toDate: TO, fromMeal: 'BREAKFAST' }).expect(201);
    expect(res.body.items).toHaveLength(2);

    const breakfast = await mealOf(TO, 'BREAKFAST');
    expect(
      breakfast.entries.map((e: { quantity: number; position: number }) => [
        e.quantity,
        e.position,
      ]),
    ).toEqual([
      [1, 0],
      [2, 1],
      [100, 2],
    ]);
    expect((await mealOf(TO, 'SNACKS')).entries).toEqual([]);
  });

  it('copies a meal into another meal', async () => {
    await seedDays();
    await copy({ fromDate: FROM, toDate: TO, fromMeal: 'BREAKFAST', toMeal: 'DINNER' }).expect(201);
    expect((await mealOf(TO, 'DINNER')).totals.calories).toBe(314.6);
  });

  it('copies a whole day into the same meals', async () => {
    await seedDays();
    await copy({ fromDate: FROM, toDate: TO }).expect(201);
    const target = await day(TO);
    expect(target.meals.map((m: { entries: unknown[] }) => m.entries.length)).toEqual([3, 0, 0, 1]);
    expect(target.totals.calories).toBe(700.4); // 85.8 + 314.6 + 300, summed exactly
  });

  it('copies snapshots as they are, even after the food changed', async () => {
    const egg = await seedDays();
    await api(app)
      .put(`/foods/${egg.id}`, { ...EGG, calories100: 999, pieceSize: 10 }, cookie)
      .expect(200);
    await copy({ fromDate: FROM, toDate: TO, fromMeal: 'BREAKFAST' }).expect(201);
    const copied = (await mealOf(TO, 'BREAKFAST')).entries.slice(1);
    expect(copied.map((e: { calories: number }) => e.calories)).toEqual([171.6, 143]);
    expect(copied[0].snapshot.pieceSize).toBe(60);
  });

  it('marks the copied foods as used, except archived ones', async () => {
    const egg = await seedDays();
    await pool.query('UPDATE foods SET last_used_at = NULL');
    await copy({ fromDate: FROM, toDate: TO }).expect(201);
    const { rows } = await pool.query('SELECT last_used_at FROM foods WHERE id = $1', [egg.id]);
    expect(rows[0].last_used_at).not.toBeNull();

    await pool.query('UPDATE foods SET last_used_at = NULL, archived_at = now()');
    await copy({ fromDate: FROM, toDate: '2026-12-05' }).expect(201);
    const after = await pool.query('SELECT last_used_at FROM foods WHERE id = $1', [egg.id]);
    expect(after.rows[0].last_used_at).toBeNull();
  });

  it('rejects copying a meal or a day onto itself', async () => {
    await seedDays();
    await copy({ fromDate: TO, toDate: TO }).expect(400);
    await copy({ fromDate: TO, toDate: TO, fromMeal: 'BREAKFAST' }).expect(400);
    await copy({ fromDate: TO, toDate: TO, fromMeal: 'BREAKFAST', toMeal: 'LUNCH' }).expect(201);
  });

  it('respects the target day’s limit and date bounds', async () => {
    await seedDays();
    await pool.query(
      `INSERT INTO food_entries (user_id, log_date, meal, entry_type, name, calories, protein, carbs, fat)
       SELECT $1, $2, 'LUNCH', 'QUICK', 'x', 1, 0, 0, 0 FROM generate_series(1, $3)`,
      [user.id, TO, LIMITS.entry.perDayMax - 3],
    );
    await copy({ fromDate: FROM, toDate: TO }).expect(409); // 98 + 3 > 100
    await copy({ fromDate: FROM, toDate: TO, fromMeal: 'BREAKFAST' }).expect(201); // 98 + 2
    await copy({ fromDate: FROM, toDate: '1999-01-01' }).expect(400);
  });

  it('copies nothing from an empty day, and never another user’s entries', async () => {
    await seedDays();
    const other = await seedUser(app);
    const theirCookie = await sessionCookieFor(app, other.id);
    const res = await api(app)
      .post('/entries/copy', { fromDate: FROM, toDate: TO }, theirCookie)
      .expect(201);
    expect(res.body.items).toEqual([]);
    expect((await day(TO)).totals.calories).toBe(85.8);
  });
});
