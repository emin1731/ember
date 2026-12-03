import type { NestExpressApplication } from '@nestjs/platform-express';
import { LIMITS } from '@ember/shared';
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ImportExportController } from '../../src/import-export/import-export.controller.js';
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

export const YOGURT = {
  name: 'Greek yogurt 2%',
  per: '100g',
  calories: 73,
  protein: 10,
  carbs: 3.6,
  fat: 2,
};
export const EGG = {
  name: 'Egg',
  per: '100g',
  calories: 143,
  protein: 12.6,
  carbs: 0.7,
  fat: 9.5,
  pieceSize: 60,
  pieceLabel: 'egg',
  defaultUnit: 'piece',
};

const preview = (file: unknown, c = cookie) =>
  api(app)
    .post('/foods/import/preview', file as object, c)
    .expect(200);
const file = (...foods: unknown[]) => ({ version: 1, foods });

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

describe('POST /api/foods/import/preview', () => {
  it('groups new items, normalizes them, ignores unknown fields and saves nothing', async () => {
    const { calories: _calories, ...noCalories } = YOGURT;
    const res = await preview({
      version: 1,
      exportedAt: '2026-12-02T10:15:00Z',
      source: 'another app',
      foods: [{ ...noCalories, brand: 'Fage' }, EGG],
    });
    expect(res.body).toEqual({
      new: [
        {
          index: 0,
          food: {
            name: 'Greek yogurt 2%',
            note: null,
            baseUnit: 'g',
            calories100: 72.4,
            protein100: 10,
            carbs100: 3.6,
            fat100: 2,
            pieceSize: null,
            pieceLabel: null,
            defaultUnit: 'g',
          },
        },
        {
          index: 1,
          food: expect.objectContaining({ name: 'Egg', pieceSize: 60, defaultUnit: 'piece' }),
        },
      ],
      duplicates: [],
      invalid: [],
      limit: { active: 0, max: LIMITS.perUser.activeFoodsMax, adding: 2, exceeded: false },
    });
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM foods');
    expect(rows[0].n).toBe(0);
  });

  it('reports invalid items with their index, name and reasons', async () => {
    const res = await preview(
      file(
        { ...YOGURT, per: '1kg' },
        { ...YOGURT, name: 'Protein mix', protein: 60, carbs: 50 },
        { ...YOGURT, name: 'Cup', pieceLabel: 'cup' },
        { per: '100g', protein: 1, carbs: 1, fat: 1 },
        'Egg',
        EGG,
      ),
    );
    expect(res.body.new.map((n: { index: number }) => n.index)).toEqual([5]);
    expect(res.body.invalid).toEqual([
      {
        index: 0,
        name: 'Greek yogurt 2%',
        reasons: [{ field: 'per', message: 'Use "100g" or "100ml"' }],
      },
      {
        index: 1,
        name: 'Protein mix',
        reasons: [
          {
            field: 'macros',
            message: 'Protein, carbs and fat add up to more than 100 g per 100 g',
          },
        ],
      },
      {
        index: 2,
        name: 'Cup',
        reasons: [{ field: 'pieceSize', message: 'Enter the size of one piece' }],
      },
      { index: 3, name: null, reasons: [{ field: 'name', message: expect.any(String) }] },
      {
        index: 4,
        name: null,
        reasons: [{ field: 'item', message: 'Each food must be an object' }],
      },
    ]);
  });

  it('keeps the first of several items with the same name in the file', async () => {
    const res = await preview(file({ ...EGG, per: 'x' }, EGG, { ...EGG, name: ' EGG ' }));
    expect(res.body.new.map((n: { index: number }) => n.index)).toEqual([1]);
    expect(res.body.invalid).toEqual([
      expect.objectContaining({ index: 0 }),
      {
        index: 2,
        name: 'EGG',
        reasons: [{ field: 'name', message: 'Same name as item 2 in this file' }],
      },
    ]);
  });

  it('shows duplicates of active foods side by side (case-insensitive); recipe names are invalid', async () => {
    const foods = await seedVectorFoods(app, user);
    await api(app).post('/foods', oatmealRequest(foods), cookie).expect(201);
    const archived = await seedFood(app, user, { name: 'Old yogurt' });
    await api(app).delete(`/foods/${archived.id}`, undefined, cookie).expect(204);

    const res = await preview(
      file(
        { ...YOGURT, name: 'OATS', protein: 13, carbs: 68, fat: 7, calories: 380 },
        { ...YOGURT, name: 'morning OATMEAL' },
        { ...YOGURT, name: 'Old yogurt' },
      ),
    );
    expect(res.body.duplicates).toEqual([
      {
        index: 0,
        existing: {
          id: foods.oats.id,
          name: 'Oats',
          note: null,
          baseUnit: 'g',
          calories100: 379,
          protein100: 13.2,
          carbs100: 67.7,
          fat100: 6.5,
          pieceSize: null,
          pieceLabel: null,
          defaultUnit: 'g',
        },
        imported: expect.objectContaining({ name: 'OATS', calories100: 380, protein100: 13 }),
        warning: null,
      },
    ]);
    expect(res.body.invalid).toEqual([
      {
        index: 1,
        name: 'morning OATMEAL',
        reasons: [{ field: 'name', message: 'The name is used by a recipe' }],
      },
    ]);
    // Archived foods don't hold their name.
    expect(res.body.new.map((n: { index: number }) => n.index)).toEqual([2]);
    expect(res.body.limit).toMatchObject({ active: 4, adding: 1, exceeded: false });
  });

  it('warns when updating a duplicate would break a recipe', async () => {
    const foods = await seedVectorFoods(app, user);
    const recipe = await api(app).post('/foods', oatmealRequest(foods), cookie).expect(201);
    const recipes = [{ id: recipe.body.id, name: 'Morning oatmeal' }];

    const { pieceSize: _p, pieceLabel: _l, defaultUnit: _d, ...eggWithoutPiece } = EGG;
    const res = await preview(
      file(
        eggWithoutPiece,
        { name: 'Milk', per: '100g', calories: 64, protein: 3.4, carbs: 4.8, fat: 3.6 },
        { name: 'Oats', per: '100g', calories: 380, protein: 13, carbs: 68, fat: 7 },
      ),
    );
    expect(res.body.duplicates.map((d: { warning: unknown }) => d.warning)).toEqual([
      {
        message: 'Recipes use this food in pieces, so its piece size cannot be removed.',
        recipes,
      },
      { message: 'Recipes use this food, so its unit cannot change.', recipes },
      null,
    ]);
  });

  it('flags an import that would go over the active food limit', async () => {
    await pool.query(
      `INSERT INTO foods (user_id, kind, name, base_unit, calories_100, protein_100, carbs_100, fat_100, default_unit)
       SELECT $1, 'FOOD', 'Food ' || n, 'g', 100, 1, 1, 1, 'g' FROM generate_series(1, $2::int) n`,
      [user.id, LIMITS.perUser.activeFoodsMax - 1],
    );
    const res = await preview(
      file(YOGURT, { ...YOGURT, name: 'Food 1' }, { ...YOGURT, name: 'Skyr' }),
    );
    expect(res.body.limit).toEqual({
      active: LIMITS.perUser.activeFoodsMax - 1,
      max: LIMITS.perUser.activeFoodsMax,
      adding: 2,
      exceeded: true,
    });
  });

  it('rejects files that are not version 1 or have no or too many foods', async () => {
    const errors = async (body: unknown) =>
      (
        await api(app)
          .post('/foods/import/preview', body as object, cookie)
          .expect(400)
      ).body.errors;
    expect(await errors({ version: 2, foods: [YOGURT] })).toEqual([
      { field: 'version', message: 'Only version 1 files can be imported' },
    ]);
    expect(await errors({ version: 1, foods: [] })).toEqual([
      { field: 'foods', message: 'The file has no foods' },
    ]);
    expect(await errors(file(...Array(LIMITS.import.foodsMax + 1).fill(YOGURT)))).toEqual([
      { field: 'foods', message: 'Import at most 1,000 foods at a time' },
    ]);
    expect(await errors([YOGURT])).toEqual([expect.objectContaining({ field: 'body' })]);
  });

  it('rejects malformed JSON (400) and bodies over 1 MB (413)', async () => {
    const raw = (body: string) =>
      request(app.getHttpServer())
        .post('/api/foods/import/preview')
        .set('X-Requested-With', 'ember')
        .set('Cookie', cookie)
        .set('Content-Type', 'application/json')
        .send(body);
    const malformed = await raw('{"version": 1, "foods": [').expect(400);
    expect(malformed.body.errors).toEqual([{ field: 'body', message: 'Malformed JSON' }]);
    const big = JSON.stringify(file({ ...YOGURT, note: 'x'.repeat(LIMITS.import.maxBytes) }));
    await raw(big).expect(413);
  });

  it('matches only the user’s own foods', async () => {
    const other = await seedUser(app, { email: 'other@example.com' });
    await seedFood(app, other);
    const res = await preview(file(EGG));
    expect(res.body.new).toHaveLength(1);
    expect(res.body.duplicates).toEqual([]);
  });

  it('is rate limited per user (spec §9) and needs a session', async () => {
    expect(Reflect.getMetadata(RATE_LIMIT_RULES, ImportExportController.prototype.preview)).toEqual(
      LIMIT_RULES.importPreview,
    );
    expect(LIMIT_RULES.importPreview).toEqual([
      expect.objectContaining({ limit: 30, windowMs: 3_600_000 }),
    ]);
    await api(app).post('/foods/import/preview', file(EGG)).expect(401);
  });
});
