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

const recent = (query = '') => api(app).get(`/foods/recent${query}`, cookie);
const names = (res: { body: { items: { name: string }[] } }) => res.body.items.map((i) => i.name);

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

describe('GET /api/foods/recent', () => {
  it('lists logged foods, newest first, without archived or never-used ones', async () => {
    for (const name of ['Egg', 'Oats', 'Milk', 'Never used', 'Archived'])
      await seedFood(app, user, { name });
    await pool.query(
      `UPDATE foods SET last_used_at = now() - interval '2 days' WHERE name = 'Egg'`,
    );
    await pool.query(`UPDATE foods SET last_used_at = now() WHERE name = 'Milk'`);
    await pool.query(
      `UPDATE foods SET last_used_at = now() - interval '1 day' WHERE name = 'Oats'`,
    );
    await pool.query(
      `UPDATE foods SET last_used_at = now(), archived_at = now() WHERE name = 'Archived'`,
    );

    expect(names(await recent().expect(200))).toEqual(['Milk', 'Oats', 'Egg']);
  });

  it('becomes recent by logging', async () => {
    const egg = await seedFood(app, user);
    expect(names(await recent())).toEqual([]);
    await api(app)
      .post(
        '/entries',
        { date: '2026-12-02', meal: 'LUNCH', foodId: egg.id, quantity: 1, unit: 'piece' },
        cookie,
      )
      .expect(201);
    expect(names(await recent())).toEqual(['Egg']);
  });

  it('returns 10 by default and at most 20', async () => {
    await pool.query(
      `INSERT INTO foods (user_id, kind, name, base_unit, calories_100, protein_100, carbs_100, fat_100, default_unit, last_used_at)
       SELECT $1, 'FOOD', 'Food ' || n, 'g', 100, 1, 1, 1, 'g', now() - n * interval '1 minute' FROM generate_series(1, 25) n`,
      [user.id],
    );
    expect((await recent()).body.items).toHaveLength(10);
    expect((await recent('?limit=20')).body.items).toHaveLength(20);
    await recent('?limit=21').expect(400);
  });

  it("never shows another user's foods", async () => {
    const other = await seedUser(app);
    await seedFood(app, other);
    await pool.query('UPDATE foods SET last_used_at = now()');
    expect(names(await recent())).toEqual([]);
  });
});
