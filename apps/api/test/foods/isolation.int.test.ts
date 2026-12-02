import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { EGG, seedFood } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';

/** Spec §9: another user's food is invisible — every route answers 404 and lists never show it. */
let app: NestExpressApplication;
let pool: pg.Pool;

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
});

describe('food isolation between users', () => {
  it("returns 404 for every route on another user's food and changes nothing", async () => {
    const alice = await seedUser(app);
    const bob = await seedUser(app);
    const food = await seedFood(app, alice);
    const bobCookie = await sessionCookieFor(app, bob.id);

    await api(app).get(`/foods/${food.id}`, bobCookie).expect(404);
    await api(app)
      .put(`/foods/${food.id}`, { ...EGG, name: 'Hacked' }, bobCookie)
      .expect(404);
    await api(app).delete(`/foods/${food.id}`, undefined, bobCookie).expect(404);
    await api(app).post(`/foods/${food.id}/restore`, {}, bobCookie).expect(404);

    const { rows } = await pool.query('SELECT name, archived_at FROM foods WHERE id = $1', [
      food.id,
    ]);
    expect(rows[0]).toEqual({ name: 'Egg', archived_at: null });
  });

  it("never lists another user's foods, active or archived", async () => {
    const alice = await seedUser(app);
    const bob = await seedUser(app);
    await seedFood(app, alice, { name: 'Alice food' });
    const archived = await seedFood(app, alice, { name: 'Alice archived' });
    await pool.query('UPDATE foods SET archived_at = now() WHERE id = $1', [archived.id]);
    const bobCookie = await sessionCookieFor(app, bob.id);

    for (const query of ['', '?q=alice', '?archived=true', '?kind=FOOD']) {
      const res = await api(app).get(`/foods${query}`, bobCookie).expect(200);
      expect(res.body.total, query).toBe(0);
    }
  });
});
