import type { NestExpressApplication } from '@nestjs/platform-express';
import { foodRequestSchema, LIMITS } from '@ember/shared';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FoodsService } from '../../src/foods/foods.service.js';
import { ProblemException } from '../../src/common/problems.js';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { asAuthUser, EGG, seedFood, seedRecipe } from '../setup/foods.js';
import { seedUser } from '../setup/users.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let service: FoodsService;

const req = (overrides = {}) => foodRequestSchema.parse({ ...EGG, ...overrides });

async function problemOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ProblemException);
  return (error as ProblemException).problem;
}

beforeAll(async () => {
  app = await createTestApp();
  pool = testPool();
  service = app.get(FoodsService);
});
afterAll(async () => {
  await pool.end();
  await app.close();
});
beforeEach(async () => {
  await truncateAll(pool);
});

describe('FoodsService', () => {
  it('stores the normalized food and returns numbers', async () => {
    const user = await seedUser(app);
    const food = await seedFood(app, user, { calories100: null, note: '  ' });
    expect(food).toMatchObject({
      kind: 'FOOD',
      name: 'Egg',
      note: null,
      calories100: 138.7, // 4 × 12.6 + 4 × 0.7 + 9 × 9.5
      protein100: 12.6,
      pieceSize: 60,
      defaultUnit: 'piece',
      archived: false,
      lastUsedAt: null,
    });
    const { rows } = await pool.query('SELECT calories_100, piece_size FROM foods');
    expect(rows[0]).toEqual({ calories_100: '138.70', piece_size: '60.00' });
  });

  it('keeps active names unique per user, case-insensitively, including recipes', async () => {
    const user = await seedUser(app);
    await seedFood(app, user, { name: 'Egg' });
    expect(await problemOf(seedFood(app, user, { name: 'EGG' }))).toMatchObject({
      type: '/problems/duplicate-name',
      status: 409,
      errors: [{ field: 'name', message: 'You already have a food or recipe with this name' }],
    });
    await seedRecipe(pool, user.id, 'Omelette', []);
    expect((await problemOf(seedFood(app, user, { name: 'omelette' }))).status).toBe(409);
    const other = await seedUser(app);
    await expect(seedFood(app, other, { name: 'Egg' })).resolves.toBeTruthy();
  });

  it('allows the name of an archived food, but not restoring it while taken', async () => {
    const user = await seedUser(app);
    const old = await seedFood(app, user);
    await service.archive(asAuthUser(user), old.id);
    await seedFood(app, user);
    const problem = await problemOf(service.restore(asAuthUser(user), old.id));
    expect(problem.type).toBe('/problems/duplicate-name');
  });

  it(`stops at ${LIMITS.perUser.activeFoodsMax} active foods and recipes`, async () => {
    const user = await seedUser(app);
    await pool.query(
      `INSERT INTO foods (user_id, kind, name, base_unit, calories_100, protein_100, carbs_100, fat_100, default_unit)
       SELECT $1, 'FOOD', 'Food ' || n, 'g', 100, 1, 1, 1, 'g' FROM generate_series(1, $2) AS n`,
      [user.id, LIMITS.perUser.activeFoodsMax],
    );
    const problem = await problemOf(seedFood(app, user, { name: 'One too many' }));
    expect(problem).toMatchObject({ type: '/problems/limit-reached', status: 409 });

    // Archived foods do not count.
    await pool.query(`UPDATE foods SET archived_at = now() WHERE name = 'Food 1'`);
    await expect(seedFood(app, user, { name: 'Now it fits' })).resolves.toBeTruthy();
  });

  it('archives idempotently and restores', async () => {
    const user = await seedUser(app);
    const food = await seedFood(app, user);
    await service.archive(asAuthUser(user), food.id);
    await service.archive(asAuthUser(user), food.id);
    expect((await service.get(asAuthUser(user), food.id)).archived).toBe(true);
    expect((await service.restore(asAuthUser(user), food.id)).archived).toBe(false);
  });

  it('refuses to turn a recipe into a food', async () => {
    const user = await seedUser(app);
    const recipeId = await seedRecipe(pool, user.id, 'Omelette', []);
    const problem = await problemOf(service.update(asAuthUser(user), recipeId, req()));
    expect(problem.errors).toEqual([
      { field: 'kind', message: 'A food cannot become a recipe or the other way round' },
    ]);
  });

  describe('foods used in recipes', () => {
    it('blocks a base unit change and lists the recipes', async () => {
      const user = await seedUser(app);
      const egg = await seedFood(app, user);
      const recipeId = await seedRecipe(pool, user.id, 'Omelette', [
        { foodId: egg.id, quantity: 120, unit: 'g' },
      ]);
      await pool.query('UPDATE foods SET archived_at = now() WHERE id = $1', [recipeId]);

      const problem = await problemOf(
        service.update(
          asAuthUser(user),
          egg.id,
          req({ baseUnit: 'ml', defaultUnit: 'ml', pieceSize: null, pieceLabel: null }),
        ),
      );
      expect(problem).toMatchObject({
        type: '/problems/food-in-use',
        status: 409,
        recipes: [{ id: recipeId, name: 'Omelette' }],
      });
    });

    it('blocks removing a piece size only when a recipe uses pieces', async () => {
      const user = await seedUser(app);
      const egg = await seedFood(app, user);
      const noPiece = { pieceSize: null, pieceLabel: null, defaultUnit: 'g' as const };

      await seedRecipe(pool, user.id, 'Cake', [{ foodId: egg.id, quantity: 100, unit: 'g' }]);
      await expect(service.update(asAuthUser(user), egg.id, req(noPiece))).resolves.toBeTruthy();

      await service.update(asAuthUser(user), egg.id, req());
      await seedRecipe(pool, user.id, 'Omelette', [{ foodId: egg.id, quantity: 2, unit: 'piece' }]);
      const problem = await problemOf(service.update(asAuthUser(user), egg.id, req(noPiece)));
      expect(problem.recipes).toEqual([{ id: expect.any(String), name: 'Omelette' }]);
    });

    it('allows changing nutrition values and the piece size', async () => {
      const user = await seedUser(app);
      const egg = await seedFood(app, user);
      await seedRecipe(pool, user.id, 'Omelette', [{ foodId: egg.id, quantity: 2, unit: 'piece' }]);
      const updated = await service.update(
        asAuthUser(user),
        egg.id,
        req({ calories100: 150, pieceSize: 55 }),
      );
      expect(updated).toMatchObject({ calories100: 150, pieceSize: 55 });
    });

    it("ignores other users' recipes", async () => {
      const user = await seedUser(app);
      const egg = await seedFood(app, user);
      const other = await seedUser(app);
      // A foreign recipe pointing at this food (cannot happen through the API) must not leak.
      await seedRecipe(pool, other.id, 'Their omelette', [
        { foodId: egg.id, quantity: 1, unit: 'piece' },
      ]);
      await expect(
        service.update(
          asAuthUser(user),
          egg.id,
          req({ baseUnit: 'ml', defaultUnit: 'ml', pieceSize: null, pieceLabel: null }),
        ),
      ).resolves.toBeTruthy();
    });
  });
});
