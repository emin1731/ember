import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/common/crypto.js';
import { TokenService } from '../../src/auth/token.service.js';
import { ProblemException } from '../../src/common/problems.js';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { seedUser } from '../setup/users.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let tokens: TokenService;

beforeAll(async () => {
  app = await createTestApp();
  pool = testPool();
  tokens = app.get(TokenService);
});
afterAll(async () => {
  await pool.end();
  await app.close();
});
beforeEach(async () => {
  await truncateAll(pool);
});

describe('TokenService', () => {
  it('stores only the SHA-256 of the token', async () => {
    const user = await seedUser(app);
    const token = await tokens.issue(user.id, 'VERIFY_EMAIL');
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const { rows } = await pool.query('SELECT token_hash FROM auth_tokens');
    expect(rows).toEqual([{ token_hash: sha256Hex(token) }]);
  });

  it('works exactly once', async () => {
    const user = await seedUser(app);
    const token = await tokens.issue(user.id, 'RESET_PASSWORD');
    await expect(tokens.consume(token, 'RESET_PASSWORD')).resolves.toMatchObject({
      userId: user.id,
    });
    await expect(tokens.consume(token, 'RESET_PASSWORD')).rejects.toBeInstanceOf(ProblemException);
  });

  it('only works for its own type', async () => {
    const user = await seedUser(app);
    const token = await tokens.issue(user.id, 'VERIFY_EMAIL');
    await expect(tokens.consume(token, 'RESET_PASSWORD')).rejects.toBeInstanceOf(ProblemException);
  });

  it('invalidates earlier unused tokens of the same type', async () => {
    const user = await seedUser(app);
    const first = await tokens.issue(user.id, 'VERIFY_EMAIL');
    const second = await tokens.issue(user.id, 'VERIFY_EMAIL');
    await expect(tokens.peek(first, 'VERIFY_EMAIL')).rejects.toBeInstanceOf(ProblemException);
    await expect(tokens.peek(second, 'VERIFY_EMAIL')).resolves.toMatchObject({ userId: user.id });
  });

  it('expires reset tokens after 1 hour', async () => {
    const user = await seedUser(app);
    const token = await tokens.issue(user.id, 'RESET_PASSWORD');
    const { rows } = await pool.query<{ hours: string }>(
      `SELECT round(extract(epoch FROM expires_at - created_at) / 3600) AS hours FROM auth_tokens`,
    );
    expect(rows[0]!.hours).toBe('1');
    await pool.query(`UPDATE auth_tokens SET expires_at = now() - interval '1 second'`);
    await expect(tokens.consume(token, 'RESET_PASSWORD')).rejects.toBeInstanceOf(ProblemException);
  });

  it('consumes under concurrency only once', async () => {
    const user = await seedUser(app);
    const token = await tokens.issue(user.id, 'VERIFY_EMAIL');
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => tokens.consume(token, 'VERIFY_EMAIL')),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
});
