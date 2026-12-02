import type { NestExpressApplication } from '@nestjs/platform-express';
import { SchedulerRegistry } from '@nestjs/schedule';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../../src/auth/token.service.js';
import { CleanupJob } from '../../src/jobs/cleanup.job.js';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';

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

const count = async (sql: string) => (await pool.query(sql)).rowCount;

describe('CleanupJob', () => {
  it('is scheduled daily at 03:00', () => {
    const job = app.get(SchedulerRegistry).getCronJob('cleanup');
    expect(job.cronTime.source).toBe('0 03 * * *');
  });

  it('deletes expired sessions, old tokens and stale unverified accounts', async () => {
    const verifiedOld = await seedUser(app);
    const unverifiedOld = await seedUser(app, { emailVerified: false });
    const unverifiedNew = await seedUser(app, { emailVerified: false });
    await pool.query(`UPDATE users SET created_at = now() - interval '8 days' WHERE id = ANY($1)`, [
      [verifiedOld.id, unverifiedOld.id],
    ]);

    await sessionCookieFor(app, verifiedOld.id); // active session
    await sessionCookieFor(app, verifiedOld.id);
    await pool.query(
      `UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE ctid = (SELECT ctid FROM sessions LIMIT 1)`,
    );

    const tokens = app.get(TokenService);
    await tokens.issue(verifiedOld.id, 'RESET_PASSWORD');
    await tokens.issue(unverifiedNew.id, 'VERIFY_EMAIL');
    await pool.query(
      `UPDATE auth_tokens SET created_at = now() - interval '8 days' WHERE user_id = $1`,
      [verifiedOld.id],
    );

    const result = await app.get(CleanupJob).run();

    expect(result).toEqual({ sessions: 1, tokens: 1, unverifiedUsers: 1 });
    expect(await count('SELECT 1 FROM sessions')).toBe(1);
    expect(await count('SELECT 1 FROM auth_tokens')).toBe(1);
    const { rows } = await pool.query<{ id: string }>('SELECT id FROM users ORDER BY id');
    expect(rows.map((r) => r.id).sort()).toEqual([verifiedOld.id, unverifiedNew.id].sort());
  });
});
