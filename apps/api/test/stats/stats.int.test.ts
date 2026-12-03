import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { isWithinGoal } from '../../src/stats/stats.service.js';
import type { UserRow } from '../../src/users/users.repository.js';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { seedFood } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;

const GOAL = { calories: 2000, protein: 150, carbs: 200, fat: 70 };

const quick = (date: string, calories: number, macros: object = {}, c = cookie) =>
  api(app)
    .post('/entries/quick', { date, meal: 'LUNCH', name: 'Lunch', calories, ...macros }, c)
    .expect(201);
const goal = (effectiveFrom: string, body: object = {}, c = cookie) =>
  api(app)
    .put('/goals', { ...GOAL, ...body, effectiveFrom }, c)
    .expect(200);
const stats = (from: string, to: string, c = cookie) =>
  api(app).get(`/stats?from=${from}&to=${to}`, c);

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

describe('GET /api/stats', () => {
  it('returns every date in the range, with nulls and zeros when nothing is logged', async () => {
    const res = await stats('2026-11-01', '2026-11-07').expect(200);
    expect(res.body.days.map((d: { date: string }) => d.date)).toEqual([
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
    ]);
    expect(res.body.days[0]).toEqual({
      date: '2026-11-01',
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      goalCalories: null,
      logged: false,
    });
    expect(res.body).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-07',
      averages: null,
      averageGoal: null,
      daysLogged: 0,
      daysWithGoal: 0,
      daysWithinGoal: 0,
    });
  });

  it('sums each day and averages over logged days only', async () => {
    const egg = await seedFood(app, user);
    await api(app)
      .post(
        '/entries',
        { date: '2026-11-02', meal: 'BREAKFAST', foodId: egg.id, quantity: 2, unit: 'piece' },
        cookie,
      )
      .expect(201);
    await quick('2026-11-02', 500, { protein: 30, carbs: 50, fat: 10 });
    await quick('2026-11-04', 1000.4, { protein: 20 });

    const res = await stats('2026-11-01', '2026-11-07').expect(200);
    const day = (date: string) => res.body.days.find((d: { date: string }) => d.date === date);
    // 2 eggs (171.6 kcal, 15.12 g protein, 0.84 g carbs, 11.4 g fat) + the 500 kcal quick add.
    expect(day('2026-11-02')).toMatchObject({
      calories: 671.6,
      protein: 45.12,
      carbs: 50.84,
      fat: 21.4,
      logged: true,
    });
    // Quick add without carbs and fat counts as 0 g.
    expect(day('2026-11-04')).toMatchObject({ calories: 1000.4, protein: 20, carbs: 0, fat: 0 });
    expect(res.body.daysLogged).toBe(2);
    expect(res.body.averages).toEqual({ calories: 836, protein: 32.6, carbs: 25.4, fat: 10.7 });
  });

  it('uses each day’s goal: stepped values, null before the first goal', async () => {
    await goal('2026-11-03');
    await goal('2026-11-05', { calories: 1800, protein: 120, carbs: 180, fat: 60 });
    for (const date of ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06']) {
      await quick(date, 1900);
    }

    const res = await stats('2026-11-01', '2026-11-07').expect(200);
    expect(res.body.days.map((d: { goalCalories: number | null }) => d.goalCalories)).toEqual([
      null,
      null,
      2000,
      2000,
      1800,
      1800,
      1800,
    ]);
    // 11-02 has no goal: left out of the within-goal count and its total.
    expect(res.body.daysLogged).toBe(4);
    expect(res.body.daysWithGoal).toBe(3);
    expect(res.body.daysWithinGoal).toBe(3);
    // Average goal over logged days with a goal: (2000 + 1800 + 1800) / 3.
    expect(res.body.averageGoal).toEqual({
      calories: 1866.7,
      protein: 130,
      carbs: 186.7,
      fat: 63.3,
    });
  });

  it('counts a day within goal at exactly ±10%, not beyond', async () => {
    await goal('2026-11-01');
    await quick('2026-11-01', 2200);
    await quick('2026-11-02', 1800);
    await quick('2026-11-03', 2200.01);
    await quick('2026-11-04', 1799.99);
    const res = await stats('2026-11-01', '2026-11-04').expect(200);
    expect(res.body.daysWithGoal).toBe(4);
    expect(res.body.daysWithinGoal).toBe(2);
    expect(isWithinGoal('2200', 2000)).toBe(true);
    expect(isWithinGoal('2200.01', 2000)).toBe(false);
  });

  it('validates the range: order, at most 366 days, date bounds', async () => {
    await stats('2025-01-01', '2026-01-01').expect(200); // 366 days
    const tooLong = await stats('2025-01-01', '2026-01-02').expect(400);
    expect(tooLong.body.errors).toEqual([{ field: 'to', message: 'Choose at most 366 days' }]);
    await stats('2026-11-07', '2026-11-01').expect(400);
    await stats('1999-12-31', '2000-01-06').expect(400);
    await stats('nope', '2026-11-01').expect(400);
    await api(app).get('/stats?from=2026-11-01', cookie).expect(400);
    await api(app).get('/stats?from=2026-11-01&to=2026-11-02&extra=1', cookie).expect(400);
  });

  it('only counts the user’s own entries and goals', async () => {
    const other = await seedUser(app, { email: 'other@example.com' });
    const otherCookie = await sessionCookieFor(app, other.id);
    await goal('2026-11-01', {}, otherCookie);
    await quick('2026-11-01', 2000, {}, otherCookie);

    const res = await stats('2026-11-01', '2026-11-01').expect(200);
    expect(res.body.days[0]).toMatchObject({ calories: 0, goalCalories: null, logged: false });
    expect(res.body.daysLogged).toBe(0);
  });

  it('requires a session', async () => {
    await api(app).get('/stats?from=2026-11-01&to=2026-11-02').expect(401);
  });
});
