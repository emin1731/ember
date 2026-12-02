import type pg from 'pg';
import { createPool } from '../../src/db/pg.js';

export function testPool(): pg.Pool {
  return createPool(process.env.DATABASE_URL ?? '', 2);
}

/** Empties every table; `users` cascades to all user-owned rows. */
export async function truncateAll(pool: pg.Pool): Promise<void> {
  await pool.query('TRUNCATE users CASCADE');
}
