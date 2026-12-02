import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { seedFood } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';
import type { UserRow } from '../../src/users/users.repository.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;
const DATE = '2026-12-02';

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

describe('GET /api/entries/day/:date', () => {
  it('always returns the four meals, even for an empty day', async () => {
    const res = await api(app).get(`/entries/day/${DATE}`, cookie).expect(200);
    expect(res.body).toEqual({
      date: DATE,
      meals: ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACKS'].map((meal) => ({
        meal,
        entries: [],
        totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      })),
      totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      goal: null,
    });
  });

  it('groups entries by meal in order and sums meal and day totals from the entries', async () => {
    const egg = await seedFood(app, user);
    const post = (body: object) =>
      api(app)
        .post('/entries', { date: DATE, ...body }, cookie)
        .expect(201);
    await post({ meal: 'BREAKFAST', foodId: egg.id, quantity: 2, unit: 'piece' }); // 171.6
    await post({ meal: 'BREAKFAST', foodId: egg.id, quantity: 50, unit: 'g' }); // 71.5
    await api(app)
      .post(
        '/entries/quick',
        { date: DATE, meal: 'SNACKS', name: 'Cake', calories: 350.3, fat: 20 },
        cookie,
      )
      .expect(201);
    await api(app)
      .post(
        '/entries/quick',
        { date: '2026-12-03', meal: 'SNACKS', name: 'Other day', calories: 999 },
        cookie,
      )
      .expect(201);

    const res = await api(app).get(`/entries/day/${DATE}`, cookie).expect(200);
    const [breakfast, lunch, , snacks] = res.body.meals;
    expect(breakfast.entries.map((e: { quantity: number }) => e.quantity)).toEqual([2, 50]);
    expect(breakfast.totals).toEqual({ calories: 243.1, protein: 21.42, carbs: 1.19, fat: 16.15 });
    expect(lunch.entries).toEqual([]);
    expect(snacks.entries[0]).toMatchObject({ name: 'Cake', calories: 350.3 });
    expect(res.body.totals).toEqual({ calories: 593.4, protein: 21.42, carbs: 1.19, fat: 36.15 });
  });

  it('rejects malformed dates', async () => {
    const res = await api(app).get('/entries/day/2026-13-01', cookie).expect(400);
    expect(res.body.errors).toEqual([
      { field: 'date', message: 'Enter a valid date (YYYY-MM-DD)' },
    ]);
  });

  it("never shows another user's entries", async () => {
    const other = await seedUser(app);
    await api(app)
      .post(
        '/entries/quick',
        { date: DATE, meal: 'LUNCH', name: 'Theirs', calories: 500 },
        await sessionCookieFor(app, other.id),
      )
      .expect(201);
    const res = await api(app).get(`/entries/day/${DATE}`, cookie).expect(200);
    expect(res.body.totals.calories).toBe(0);
  });
});
