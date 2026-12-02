import type { NestExpressApplication } from '@nestjs/platform-express';
import { addDays, todayInTimeZone } from '@ember/shared';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';
import type { UserRow } from '../../src/users/users.repository.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;

const GOAL = { calories: 2000, protein: 140, carbs: 200, fat: 70 };
const today = () => todayInTimeZone('UTC');
const save = (body: object, c = cookie) => api(app).put('/goals', body, c);
const dayGoal = async (date: string, c = cookie) =>
  (await api(app).get(`/entries/day/${date}`, c).expect(200)).body.goal;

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

describe('PUT /api/goals', () => {
  it('creates goals effective today by default, and replaces them on the same date', async () => {
    const created = await save(GOAL).expect(200);
    expect(created.body).toMatchObject({ ...GOAL, effectiveFrom: today() });

    const replaced = await save({ ...GOAL, calories: 2200 }).expect(200);
    expect(replaced.body).toMatchObject({ id: created.body.id, calories: 2200 });
    const list = await api(app).get('/goals', cookie).expect(200);
    expect(list.body.items).toHaveLength(1);
  });

  it('uses today in the user’s timezone', async () => {
    await pool.query(`UPDATE users SET timezone = 'Pacific/Kiritimati' WHERE id = $1`, [user.id]);
    cookie = await sessionCookieFor(app, user.id);
    const res = await save(GOAL).expect(200);
    expect(res.body.effectiveFrom).toBe(todayInTimeZone('Pacific/Kiritimati'));
  });

  it('validates whole numbers, ranges and the date range', async () => {
    const res = await save({ calories: 400, protein: 1.5, carbs: 2001, fat: -1 }).expect(400);
    expect(res.body.errors.map((e: { field: string }) => e.field).sort()).toEqual([
      'calories',
      'carbs',
      'fat',
      'protein',
    ]);
    await save({ ...GOAL, effectiveFrom: '1999-12-31' }).expect(400);
    await save({ ...GOAL, effectiveFrom: addDays(today(), 366) }).expect(400);
    await save({ ...GOAL, effectiveFrom: addDays(today(), 30) }).expect(200);
  });
});

describe('goal for a date', () => {
  it('uses the latest goal effective on or before each date', async () => {
    await save({ ...GOAL, effectiveFrom: '2026-01-01' }).expect(200);
    await save({ ...GOAL, calories: 1800, effectiveFrom: '2026-06-01' }).expect(200);

    const current = (date: string) =>
      api(app).get(`/goals/current?date=${date}`, cookie).expect(200);
    expect((await current('2025-12-31')).body).toEqual({ goal: null });
    expect((await current('2026-01-01')).body.goal.calories).toBe(2000);
    expect((await current('2026-05-31')).body.goal.calories).toBe(2000);
    expect((await current('2026-06-01')).body.goal.calories).toBe(1800);
    expect((await current('2027-01-01')).body.goal.calories).toBe(1800);
    await api(app).get('/goals/current?date=nope', cookie).expect(400);
  });

  it('changing goals effective today leaves yesterday unchanged (spec §12 must-have)', async () => {
    const yesterday = addDays(today(), -1);
    await save({ ...GOAL, effectiveFrom: addDays(today(), -10) }).expect(200);
    await save({ ...GOAL, calories: 2400, protein: 160 }).expect(200);

    expect(await dayGoal(yesterday)).toEqual({ ...GOAL, effectiveFrom: addDays(today(), -10) });
    expect(await dayGoal(today())).toEqual({
      ...GOAL,
      calories: 2400,
      protein: 160,
      effectiveFrom: today(),
    });
    expect(await dayGoal(addDays(today(), -11))).toBeNull();
  });

  it('lists all records, newest first, including future ones', async () => {
    for (const date of ['2026-01-01', addDays(today(), 7), '2025-06-01']) {
      await save({ ...GOAL, effectiveFrom: date }).expect(200);
    }
    const res = await api(app).get('/goals', cookie).expect(200);
    expect(res.body.items.map((g: { effectiveFrom: string }) => g.effectiveFrom)).toEqual([
      addDays(today(), 7),
      '2026-01-01',
      '2025-06-01',
    ]);
  });
});

describe('DELETE /api/goals/:id', () => {
  it('removes a record; days fall back to the previous goal', async () => {
    await save({ ...GOAL, effectiveFrom: addDays(today(), -5) }).expect(200);
    const newer = await save({ ...GOAL, calories: 2500 }).expect(200);
    await api(app).delete(`/goals/${newer.body.id}`, undefined, cookie).expect(204);
    expect((await dayGoal(today())).calories).toBe(2000);
    await api(app).delete(`/goals/${newer.body.id}`, undefined, cookie).expect(404);
  });
});

describe('goal isolation', () => {
  it("never shows or deletes another user's goals", async () => {
    const goal = await save(GOAL).expect(200);
    const other = await seedUser(app);
    const theirCookie = await sessionCookieFor(app, other.id);

    await api(app).delete(`/goals/${goal.body.id}`, undefined, theirCookie).expect(404);
    expect((await api(app).get('/goals', theirCookie).expect(200)).body.items).toEqual([]);
    expect((await api(app).get('/goals/current', theirCookie).expect(200)).body.goal).toBeNull();
    expect(await dayGoal(today(), theirCookie)).toBeNull();
    expect((await dayGoal(today())).calories).toBe(2000);
  });
});
