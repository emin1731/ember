import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { EGG } from '../setup/foods.js';
import { api } from '../setup/http.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let cookie: string;
let userId: string;

const create = (body: object) => api(app).post('/foods', body, cookie);
const list = (query = '') => api(app).get(`/foods${query}`, cookie);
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
  const user = await seedUser(app);
  userId = user.id;
  cookie = await sessionCookieFor(app, user.id);
});

describe('POST /api/foods', () => {
  it('creates a food (201) and returns it', async () => {
    const res = await create(EGG).expect(201);
    expect(res.body).toMatchObject({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      kind: 'FOOD',
      name: 'Egg',
      calories100: 143,
      pieceSize: 60,
      pieceLabel: 'egg',
      defaultUnit: 'piece',
      archived: false,
    });
    await api(app).get(`/foods/${res.body.id}`, cookie).expect(200);
  });

  it('reports field errors', async () => {
    const res = await create({ ...EGG, name: '', protein100: -1, pieceSize: null }).expect(400);
    const fields = res.body.errors.map((e: { field: string }) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'protein100']));
  });

  it('reports cross-field rules once fields are valid', async () => {
    const res = await create({ ...EGG, protein100: 60, carbs100: 30, fat100: 20 }).expect(400);
    expect(res.body.errors).toEqual([
      { field: 'macros', message: 'Protein, carbs and fat add up to more than 100 g per 100 g' },
    ]);
  });

  it('409s on a duplicate active name', async () => {
    await create(EGG).expect(201);
    const res = await create({ ...EGG, name: ' egg ' }).expect(409);
    expect(res.body.type).toBe('/problems/duplicate-name');
  });

  it('needs a verified session and the CSRF header', async () => {
    await api(app).post('/foods', EGG).expect(401);
    const unverified = await seedUser(app, { emailVerified: false });
    await api(app)
      .post('/foods', EGG, await sessionCookieFor(app, unverified.id))
      .expect(403);
  });
});

describe('GET /api/foods', () => {
  beforeEach(async () => {
    for (const name of ['Greek yogurt 2%', 'Egg', 'Banana', 'Yogurt drink', 'Rice 100_g']) {
      await create({ ...EGG, name }).expect(201);
    }
  });

  it('lists active foods alphabetically when nothing has been used', async () => {
    const res = await list().expect(200);
    expect(names(res)).toEqual(['Banana', 'Egg', 'Greek yogurt 2%', 'Rice 100_g', 'Yogurt drink']);
    expect(res.body).toMatchObject({ page: 1, size: 20, total: 5 });
  });

  it('ranks recently used foods first', async () => {
    await pool.query(`UPDATE foods SET last_used_at = now() - interval '1 day' WHERE name = 'Egg'`);
    await pool.query(`UPDATE foods SET last_used_at = now() WHERE name = 'Yogurt drink'`);
    expect(names(await list())).toEqual([
      'Yogurt drink',
      'Egg',
      'Banana',
      'Greek yogurt 2%',
      'Rice 100_g',
    ]);
  });

  it('searches case-insensitively anywhere in the name', async () => {
    expect(names(await list('?q=YOG'))).toEqual(['Greek yogurt 2%', 'Yogurt drink']);
  });

  it('treats % and _ in the search literally', async () => {
    expect(names(await list(`?q=${encodeURIComponent('2%')}`))).toEqual(['Greek yogurt 2%']);
    expect(names(await list('?q=0_g'))).toEqual(['Rice 100_g']);
    expect(names(await list('?q=_'))).toEqual(['Rice 100_g']);
  });

  it('paginates with a total', async () => {
    const first = await list('?size=2').expect(200);
    const third = await list('?size=2&page=3').expect(200);
    expect(names(first)).toEqual(['Banana', 'Egg']);
    expect(names(third)).toEqual(['Yogurt drink']);
    expect(third.body).toMatchObject({ page: 3, size: 2, total: 5 });
  });

  it('filters by kind', async () => {
    await pool.query(
      `INSERT INTO foods (user_id, kind, name, base_unit, default_unit, servings) VALUES ($1, 'RECIPE', 'Omelette', 'g', 'serving', 1)`,
      [userId],
    );
    expect(names(await list('?kind=RECIPE'))).toEqual(['Omelette']);
    expect(await list('?kind=FOOD').then((r) => r.body.total)).toBe(5);
  });

  it('rejects bad query parameters', async () => {
    await list('?size=500').expect(400);
    await list('?page=0').expect(400);
    await list('?archived=maybe').expect(400);
    await list('?unknown=1').expect(400);
  });
});

describe('archive and restore', () => {
  it('hides archived foods from the list and shows them under ?archived=true', async () => {
    const { body: egg } = await create(EGG).expect(201);
    await api(app).delete(`/foods/${egg.id}`, undefined, cookie).expect(204);

    expect((await list()).body.total).toBe(0);
    expect(names(await list('?archived=true'))).toEqual(['Egg']);
    const archived = await api(app).get(`/foods/${egg.id}`, cookie).expect(200);
    expect(archived.body.archived).toBe(true);

    const restored = await api(app).post(`/foods/${egg.id}/restore`, {}, cookie).expect(200);
    expect(restored.body.archived).toBe(false);
    expect(names(await list())).toEqual(['Egg']);
  });

  it('409s when restoring into a name that is now taken', async () => {
    const { body: old } = await create(EGG).expect(201);
    await api(app).delete(`/foods/${old.id}`, undefined, cookie).expect(204);
    await create(EGG).expect(201);
    const res = await api(app).post(`/foods/${old.id}/restore`, {}, cookie).expect(409);
    expect(res.body.type).toBe('/problems/duplicate-name');
  });
});

describe('PUT /api/foods/:id', () => {
  it('replaces the food', async () => {
    const { body: egg } = await create(EGG).expect(201);
    const res = await api(app)
      .put(
        `/foods/${egg.id}`,
        { ...EGG, name: 'Egg (large)', pieceSize: 70, note: 'Free range' },
        cookie,
      )
      .expect(200);
    expect(res.body).toMatchObject({ name: 'Egg (large)', pieceSize: 70, note: 'Free range' });
    expect(Date.parse(res.body.updatedAt)).toBeGreaterThanOrEqual(Date.parse(egg.updatedAt));
  });

  it('can edit archived foods', async () => {
    const { body: egg } = await create(EGG).expect(201);
    await api(app).delete(`/foods/${egg.id}`, undefined, cookie).expect(204);
    await api(app)
      .put(`/foods/${egg.id}`, { ...EGG, calories100: 150 }, cookie)
      .expect(200);
  });
});

describe('ids', () => {
  it('404s for malformed and unknown ids alike', async () => {
    await api(app).get('/foods/not-a-uuid', cookie).expect(404);
    await api(app).get('/foods/0193a5c2-0000-7000-8000-000000000000', cookie).expect(404);
    await api(app)
      .delete('/foods/0193a5c2-0000-7000-8000-000000000000', undefined, cookie)
      .expect(404);
  });
});
