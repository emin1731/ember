import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testPool, truncateAll } from '../setup/db.js';

let pool: pg.Pool;

async function insertUser(email = 'a@example.com'): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, display_name) VALUES ($1, 'hash', 'A') RETURNING id`,
    [email],
  );
  return rows[0]!.id;
}

async function insertFood(userId: string, overrides: Record<string, unknown> = {}) {
  const row: Record<string, unknown> = {
    user_id: userId,
    kind: 'FOOD',
    name: 'Egg',
    base_unit: 'g',
    calories_100: 143,
    protein_100: 12.6,
    carbs_100: 0.7,
    fat_100: 9.5,
    default_unit: 'g',
    ...overrides,
  };
  const cols = Object.keys(row);
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO foods (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    Object.values(row),
  );
  return rows[0]!.id;
}

/** Postgres error code for a CHECK constraint violation. */
const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';

beforeAll(() => {
  pool = testPool();
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await truncateAll(pool);
});

describe('schema', () => {
  it('fills ids with time-ordered UUIDv7 values', async () => {
    const a = await insertUser('a@example.com');
    const b = await insertUser('b@example.com');
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
    expect(a < b).toBe(true);
  });

  it('keeps emails unique case-insensitively', async () => {
    await insertUser('Same@Example.com');
    await expect(insertUser('same@example.com')).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  it('reads DATE columns as YYYY-MM-DD strings', async () => {
    const { rows } = await pool.query<{ d: unknown }>(`SELECT DATE '2026-12-02' AS d`);
    expect(rows[0]!.d).toBe('2026-12-02');
  });

  it('rejects a food without macros', async () => {
    const user = await insertUser();
    await expect(insertFood(user, { protein_100: null })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint: 'ck_foods_food_shape',
    });
  });

  it('rejects a piece default unit without a piece size', async () => {
    const user = await insertUser();
    await expect(insertFood(user, { default_unit: 'piece' })).rejects.toMatchObject({
      constraint: 'ck_foods_food_shape',
    });
    await expect(
      insertFood(user, { default_unit: 'piece', piece_size: 60, piece_label: 'egg' }),
    ).resolves.toBeTypeOf('string');
  });

  it('rejects a default unit that does not match the base unit', async () => {
    const user = await insertUser();
    await expect(insertFood(user, { base_unit: 'ml', default_unit: 'g' })).rejects.toMatchObject({
      constraint: 'ck_foods_food_shape',
    });
  });

  it('limits combined macros for g foods but not ml foods', async () => {
    const user = await insertUser();
    const honey = { protein_100: 0.4, carbs_100: 116, fat_100: 0, calories_100: 420 };
    await expect(insertFood(user, { name: 'Honey', ...honey })).rejects.toMatchObject({
      constraint: 'ck_foods_macro_sum',
    });
    await expect(
      insertFood(user, { name: 'Honey', base_unit: 'ml', default_unit: 'ml', ...honey }),
    ).resolves.toBeTypeOf('string');
  });

  it('keeps active food names unique per user, ignoring case and archived foods', async () => {
    const user = await insertUser();
    await insertFood(user, { name: 'Egg', archived_at: new Date() });
    await insertFood(user, { name: 'Egg' });
    await expect(insertFood(user, { name: 'EGG' })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
      constraint: 'ux_foods_user_name_active',
    });
    const other = await insertUser('b@example.com');
    await expect(insertFood(other, { name: 'Egg' })).resolves.toBeTypeOf('string');
  });

  it('rejects a quick entry that references a food', async () => {
    const user = await insertUser();
    const food = await insertFood(user);
    await expect(
      pool.query(
        `INSERT INTO food_entries (user_id, log_date, meal, entry_type, food_id, name, calories, protein, carbs, fat)
         VALUES ($1, '2026-12-02', 'LUNCH', 'QUICK', $2, 'Snack', 200, 0, 0, 0)`,
        [user, food],
      ),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION, constraint: 'ck_entries_quick' });
  });

  it('deletes everything a user owns, including recipes and their ingredients', async () => {
    const user = await insertUser();
    const food = await insertFood(user);
    const recipe = await insertFood(user, {
      kind: 'RECIPE',
      name: 'Omelette',
      calories_100: null,
      protein_100: null,
      carbs_100: null,
      fat_100: null,
      servings: 2,
      default_unit: 'serving',
    });
    await pool.query(
      `INSERT INTO recipe_ingredients (recipe_id, food_id, quantity, unit, position) VALUES ($1, $2, 120, 'g', 0)`,
      [recipe, food],
    );
    await pool.query(`INSERT INTO sessions (id, user_id, expires_at) VALUES ('s1', $1, now())`, [
      user,
    ]);

    await pool.query('DELETE FROM users WHERE id = $1', [user]);

    for (const table of ['foods', 'recipe_ingredients', 'sessions', 'food_entries', 'goals']) {
      const { rows } = await pool.query<{ n: string }>(`SELECT count(*) AS n FROM ${table}`);
      expect(rows[0]!.n, table).toBe('0');
    }
  });
});
