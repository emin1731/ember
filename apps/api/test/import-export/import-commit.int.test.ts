import type { NestExpressApplication } from '@nestjs/platform-express';
import { LIMITS, todayInTimeZone } from '@ember/shared';
import type pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ImportExportController } from '../../src/import-export/import-export.controller.js';
import { LIMIT_RULES, RATE_LIMIT_RULES } from '../../src/rate-limit/rate-limit.js';
import type { UserRow } from '../../src/users/users.repository.js';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { oatmealRequest, seedFood, seedVectorFoods } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { EGG, importFile, YOGURT } from '../setup/import-files.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let user: UserRow;
let cookie: string;

const commit = (file: unknown, strategy?: string, c = cookie) =>
  api(app).post(
    strategy ? `/foods/import?duplicateStrategy=${strategy}` : '/foods/import',
    file as object,
    c,
  );
const foodNamed = async (name: string) =>
  (
    await pool.query(
      `SELECT * FROM foods WHERE user_id = $1 AND lower(name) = lower($2) AND archived_at IS NULL`,
      [user.id, name],
    )
  ).rows[0];
const foodCount = async (userId = user.id) =>
  (await pool.query(`SELECT count(*)::int AS n FROM foods WHERE user_id = $1`, [userId])).rows[0].n;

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

describe('POST /api/foods/import', () => {
  it('creates new foods and skips duplicates by default', async () => {
    await seedFood(app, user, { note: 'Free range' });
    const res = await commit(
      importFile(YOGURT, { ...EGG, name: 'EGG', calories: 150 }, { ...YOGURT, per: 'cup' }),
    ).expect(200);
    expect(res.body).toEqual({ created: 1, updated: 0, skipped: 1, invalid: 1 });

    const yogurt = await foodNamed('Greek yogurt 2%');
    expect(yogurt).toMatchObject({
      kind: 'FOOD',
      base_unit: 'g',
      calories_100: '73.00',
      protein_100: '10.00',
      carbs_100: '3.60',
      fat_100: '2.00',
      default_unit: 'g',
    });
    // Skip leaves the existing food unchanged.
    expect(await foodNamed('Egg')).toMatchObject({
      name: 'Egg',
      calories_100: '143.00',
      note: 'Free range',
    });
  });

  it('with UPDATE, fully replaces duplicates with the imported values', async () => {
    const egg = await seedFood(app, user, { note: 'Free range' });
    const { pieceSize: _p, pieceLabel: _l, defaultUnit: _d, ...plainEgg } = EGG;
    const res = await commit(
      importFile({ ...plainEgg, name: 'EGG', per: '100ml', calories: 150 }),
      'UPDATE',
    ).expect(200);
    expect(res.body).toEqual({ created: 0, updated: 1, skipped: 0, invalid: 0 });
    expect(await foodNamed('egg')).toMatchObject({
      id: egg.id,
      name: 'EGG',
      note: null,
      base_unit: 'ml',
      calories_100: '150.00',
      piece_size: null,
      piece_label: null,
      default_unit: 'ml',
    });
  });

  it('with UPDATE, leaves foods that recipes need unchanged and counts them as invalid', async () => {
    const foods = await seedVectorFoods(app, user);
    await api(app).post('/foods', oatmealRequest(foods), cookie).expect(201);
    const res = await commit(
      importFile(
        { name: 'Milk', per: '100g', calories: 64, protein: 3.4, carbs: 4.8, fat: 3.6 },
        { name: 'Oats', per: '100g', calories: 380, protein: 13, carbs: 68, fat: 7 },
      ),
      'UPDATE',
    ).expect(200);
    expect(res.body).toEqual({ created: 0, updated: 1, skipped: 0, invalid: 1 });
    expect(await foodNamed('Milk')).toMatchObject({ base_unit: 'ml' });
    expect(await foodNamed('Oats')).toMatchObject({ calories_100: '380.00' });
  });

  it('refuses the whole import when it would pass the active food limit', async () => {
    await pool.query(
      `INSERT INTO foods (user_id, kind, name, base_unit, calories_100, protein_100, carbs_100, fat_100, default_unit)
       SELECT $1, 'FOOD', 'Food ' || n, 'g', 100, 1, 1, 1, 'g' FROM generate_series(1, $2::int) n`,
      [user.id, LIMITS.perUser.activeFoodsMax - 1],
    );
    const res = await commit(importFile(YOGURT, { ...YOGURT, name: 'Skyr' })).expect(409);
    expect(res.body.type).toBe('/problems/limit-reached');
    expect(await foodCount()).toBe(LIMITS.perUser.activeFoodsMax - 1);
    // Updating existing foods adds nothing, so it is still allowed.
    await commit(importFile({ ...YOGURT, name: 'Food 1' }), 'UPDATE').expect(200);
  });

  describe('when a write fails', () => {
    afterEach(async () => {
      await pool.query('DROP TRIGGER IF EXISTS fail_import ON foods');
      await pool.query('DROP FUNCTION IF EXISTS fail_import()');
    });

    const failOn = async (when: string, raise: string) => {
      await pool.query(`
        CREATE FUNCTION fail_import() RETURNS trigger AS $$
        BEGIN
          IF NEW.name = 'Boom' THEN ${raise}; END IF;
          RETURN NEW;
        END $$ LANGUAGE plpgsql`);
      await pool.query(
        `CREATE TRIGGER fail_import BEFORE ${when} ON foods FOR EACH ROW EXECUTE FUNCTION fail_import()`,
      );
    };

    it('saves nothing', async () => {
      await seedFood(app, user, { name: 'Boom' });
      await failOn('UPDATE', `RAISE EXCEPTION 'disk full'`);
      await commit(importFile(YOGURT, { ...EGG, name: 'Boom' }), 'UPDATE').expect(500);
      expect(await foodCount()).toBe(1);
    });

    it('reports a name taken in the meantime as a duplicate name', async () => {
      await failOn(
        'INSERT',
        `RAISE unique_violation USING CONSTRAINT = 'ux_foods_user_name_active'`,
      );
      const res = await commit(importFile(YOGURT, { ...EGG, name: 'Boom' })).expect(409);
      expect(res.body.type).toBe('/problems/duplicate-name');
      expect(await foodCount()).toBe(0);
    });
  });

  it('validates the file and the strategy, and is rate limited', async () => {
    await commit({ version: 2, foods: [YOGURT] }).expect(400);
    await commit(importFile(YOGURT), 'MERGE').expect(400);
    expect(await foodCount()).toBe(0);
    expect(Reflect.getMetadata(RATE_LIMIT_RULES, ImportExportController.prototype.import)).toEqual(
      LIMIT_RULES.importCommit,
    );
    expect(LIMIT_RULES.importCommit).toEqual([
      expect.objectContaining({ limit: 10, windowMs: 3_600_000 }),
    ]);
    await commit(importFile(YOGURT), undefined, '').expect(401);
  });
});

describe('GET /api/foods/export', () => {
  it('downloads the active foods by name, without recipes or archived foods', async () => {
    const foods = await seedVectorFoods(app, user);
    await api(app).post('/foods', oatmealRequest(foods), cookie).expect(201);
    const old = await seedFood(app, user, { name: 'Archived bread' });
    await api(app).delete(`/foods/${old.id}`, undefined, cookie).expect(204);
    await seedFood(app, user, { name: 'apple', note: 'Gala', pieceSize: 180, pieceLabel: null });

    const res = await api(app).get('/foods/export', cookie).expect(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="ember-foods-${todayInTimeZone('UTC')}.json"`,
    );
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.version).toBe(1);
    expect(Date.parse(res.body.exportedAt)).not.toBeNaN();
    expect(res.body.foods.map((f: { name: string }) => f.name)).toEqual([
      'apple',
      'Egg',
      'Milk',
      'Oats',
    ]);
    expect(res.body.foods[0]).toEqual({
      name: 'apple',
      note: 'Gala',
      per: '100g',
      calories: 143,
      protein: 12.6,
      carbs: 0.7,
      fat: 9.5,
      pieceSize: 180,
      defaultUnit: 'piece',
    });
    expect(res.body.foods[2]).toEqual({
      name: 'Milk',
      per: '100ml',
      calories: 64,
      protein: 3.4,
      carbs: 4.8,
      fat: 3.6,
      defaultUnit: 'ml',
    });
  });

  it('names the file with today in the user’s timezone', async () => {
    await pool.query(`UPDATE users SET timezone = 'Pacific/Kiritimati' WHERE id = $1`, [user.id]);
    cookie = await sessionCookieFor(app, user.id);
    const res = await api(app).get('/foods/export', cookie).expect(200);
    expect(res.headers['content-disposition']).toContain(
      `ember-foods-${todayInTimeZone('Pacific/Kiritimati')}.json`,
    );
  });

  it('round-trips: an export imports cleanly into a new account and exports the same', async () => {
    await seedVectorFoods(app, user);
    await seedFood(app, user, {
      name: 'Skyr',
      baseUnit: 'g',
      note: 'Plain',
      pieceSize: null,
      pieceLabel: null,
      defaultUnit: 'g',
    });
    const exported = (await api(app).get('/foods/export', cookie).expect(200)).body;

    const other = await seedUser(app, { email: 'new-account@example.com' });
    const otherCookie = await sessionCookieFor(app, other.id);
    const preview = await api(app).post('/foods/import/preview', exported, otherCookie).expect(200);
    expect(preview.body).toMatchObject({ duplicates: [], invalid: [] });
    expect(preview.body.new).toHaveLength(4);
    expect((await commit(exported, undefined, otherCookie).expect(200)).body).toEqual({
      created: 4,
      updated: 0,
      skipped: 0,
      invalid: 0,
    });

    const again = (await api(app).get('/foods/export', otherCookie).expect(200)).body;
    expect(again.foods).toEqual(exported.foods);
  });

  it('only exports the user’s own foods', async () => {
    const other = await seedUser(app, { email: 'other@example.com' });
    await seedFood(app, other);
    const res = await api(app).get('/foods/export', cookie).expect(200);
    expect(res.body.foods).toEqual([]);
  });
});
