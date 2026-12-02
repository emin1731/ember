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
const DATE = '2026-12-02';

async function logEggs(quantity = 2) {
  const egg = await seedFood(app, user);
  const res = await api(app)
    .post(
      '/entries',
      { date: DATE, meal: 'BREAKFAST', foodId: egg.id, quantity, unit: 'piece' },
      cookie,
    )
    .expect(201);
  return { egg, entry: res.body };
}

const patch = (id: string, body: object) => api(app).patch(`/entries/${id}`, body, cookie);
const day = (date = DATE) => api(app).get(`/entries/day/${date}`, cookie).expect(200);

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

describe('PATCH /api/entries/:id', () => {
  it('recalculates from the snapshot when quantity or unit change', async () => {
    const { entry } = await logEggs();
    const res = await patch(entry.id, { quantity: 150, unit: 'g' }).expect(200);
    expect(res.body).toMatchObject({
      quantity: 150,
      unit: 'g',
      baseAmount: 150,
      calories: 214.5,
      fat: 14.25,
    });
    const half = await patch(entry.id, { quantity: 0.5, unit: 'piece' }).expect(200);
    expect(half.body).toMatchObject({ baseAmount: 30, calories: 42.9 });
  });

  it('keeps the logged values when the food is edited afterwards (spec §12 must-have)', async () => {
    const { egg, entry } = await logEggs();
    await api(app)
      .put(`/foods/${egg.id}`, { ...EGG, calories100: 200, protein100: 20, pieceSize: 50 }, cookie)
      .expect(200);

    const res = await day();
    expect(res.body.meals[0].entries[0]).toMatchObject({ calories: 171.6, baseAmount: 120 });
    expect(res.body.totals.calories).toBe(171.6);

    // Editing the quantity still uses the snapshot (60 g pieces, 143 kcal/100 g).
    const edited = await patch(entry.id, { quantity: 1 }).expect(200);
    expect(edited.body).toMatchObject({ baseAmount: 60, calories: 85.8 });
  });

  it('rejects units the snapshot does not allow', async () => {
    const { entry } = await logEggs();
    const res = await patch(entry.id, { unit: 'ml' }).expect(400);
    expect(res.body.errors[0].field).toBe('unit');
  });

  it('rejects fields that the entry type does not allow', async () => {
    const { entry } = await logEggs();
    const food = await patch(entry.id, { calories: 10, name: 'x' }).expect(400);
    expect(food.body.errors.map((e: { field: string }) => e.field)).toEqual(['name', 'calories']);

    const quick = await api(app)
      .post('/entries/quick', { date: DATE, meal: 'SNACKS', name: 'Cake', calories: 300 }, cookie)
      .expect(201);
    const res = await patch(quick.body.id, { quantity: 2 }).expect(400);
    expect(res.body.errors).toEqual([
      { field: 'quantity', message: 'Not allowed for this kind of entry' },
    ]);
  });

  it('edits quick entries', async () => {
    const quick = await api(app)
      .post('/entries/quick', { date: DATE, meal: 'SNACKS', name: 'Cake', calories: 300 }, cookie)
      .expect(201);
    const res = await patch(quick.body.id, { name: 'Cheesecake', calories: 420.5, fat: 30 }).expect(
      200,
    );
    expect(res.body).toMatchObject({ name: 'Cheesecake', calories: 420.5, protein: 0, fat: 30 });
  });

  it('moves entries to the end of another meal or day', async () => {
    const { egg, entry } = await logEggs();
    await api(app)
      .post(
        '/entries',
        { date: DATE, meal: 'LUNCH', foodId: egg.id, quantity: 1, unit: 'piece' },
        cookie,
      )
      .expect(201);

    const moved = await patch(entry.id, { meal: 'LUNCH' }).expect(200);
    expect(moved.body).toMatchObject({ meal: 'LUNCH', position: 1 });

    const nextDay = await patch(entry.id, { date: '2026-12-03' }).expect(200);
    expect(nextDay.body).toMatchObject({ date: '2026-12-03', meal: 'LUNCH', position: 0 });
    expect((await day()).body.totals.calories).toBe(85.8);
    expect((await day('2026-12-03')).body.totals.calories).toBe(171.6);
  });

  it('checks the target day’s date bounds and limit', async () => {
    const { entry } = await logEggs();
    await patch(entry.id, { date: '1999-12-31' }).expect(400);
    await pool.query(
      `INSERT INTO food_entries (user_id, log_date, meal, entry_type, name, calories, protein, carbs, fat)
       SELECT $1, '2026-12-03', 'LUNCH', 'QUICK', 'x', 1, 0, 0, 0 FROM generate_series(1, $2)`,
      [user.id, LIMITS.entry.perDayMax],
    );
    await patch(entry.id, { date: '2026-12-03' }).expect(409);
  });

  it('needs something to change', async () => {
    const { entry } = await logEggs();
    await patch(entry.id, {}).expect(400);
  });
});

describe('DELETE /api/entries/:id', () => {
  it('deletes the entry', async () => {
    const { entry } = await logEggs();
    await api(app).delete(`/entries/${entry.id}`, undefined, cookie).expect(204);
    expect((await day()).body.totals.calories).toBe(0);
    await api(app).delete(`/entries/${entry.id}`, undefined, cookie).expect(404);
  });
});

describe('entry isolation', () => {
  it("404s on another user's entry and leaves it alone", async () => {
    const { entry } = await logEggs();
    const other = await seedUser(app);
    const theirCookie = await sessionCookieFor(app, other.id);

    await api(app).patch(`/entries/${entry.id}`, { quantity: 5 }, theirCookie).expect(404);
    await api(app).delete(`/entries/${entry.id}`, undefined, theirCookie).expect(404);
    expect((await day()).body.meals[0].entries[0]).toMatchObject({ quantity: 2, calories: 171.6 });
  });
});
