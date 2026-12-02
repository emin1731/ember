import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RateLimitStore } from '../../src/rate-limit/rate-limit.store.js';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { api, cookieFrom } from '../setup/http.js';
import { seedUser, TEST_PASSWORD } from '../setup/users.js';

/** Stands in for any regular (verified-only) endpoint until the real ones exist. */
@Controller('protected-test')
class ProtectedController {
  @Get()
  get() {
    return { ok: true };
  }
}

let app: NestExpressApplication;
let pool: pg.Pool;

const login = (email: string, password = TEST_PASSWORD, cookie?: string) =>
  api(app).post('/auth/login', { email, password }, cookie);

async function sessionCount(): Promise<number> {
  return (await pool.query('SELECT 1 FROM sessions')).rowCount ?? 0;
}

beforeAll(async () => {
  app = await createTestApp([ProtectedController]);
  pool = testPool();
});
afterAll(async () => {
  await pool.end();
  await app.close();
});
beforeEach(async () => {
  await truncateAll(pool);
  app.get(RateLimitStore).reset();
});

describe('POST /api/auth/login', () => {
  it('starts a session and returns the user', async () => {
    const user = await seedUser(app, { email: 'ann@example.com' });
    const res = await login('  ANN@example.com ').expect(200);

    expect(res.body).toEqual({
      id: user.id,
      email: 'ann@example.com',
      displayName: user.displayName,
      timezone: 'UTC',
      emailVerified: true,
    });
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/^ember_session=[A-Za-z0-9_-]{43};/);
    expect(setCookie).toMatch(/Max-Age=259\d{4}/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');

    const me = await api(app).get('/auth/me', cookieFrom(res.headers['set-cookie'])).expect(200);
    expect(me.body.id).toBe(user.id);
  });

  it('gives the same generic error for a wrong password and an unknown email', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    const wrong = await login('ann@example.com', 'not-the-password').expect(401);
    const unknown = await login('nobody@example.com').expect(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body).toMatchObject({
      type: '/problems/invalid-credentials',
      title: 'Invalid email or password',
    });
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  it('creates a new session on every login and ends the one the browser had', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    const first = cookieFrom((await login('ann@example.com').expect(200)).headers['set-cookie']);
    const second = cookieFrom(
      (await login('ann@example.com', TEST_PASSWORD, first).expect(200)).headers['set-cookie'],
    );

    expect(second).not.toBe(first);
    expect(await sessionCount()).toBe(1);
    await api(app).get('/auth/me', first).expect(401);
    await api(app).get('/auth/me', second).expect(200);
  });

  it('lets unverified users log in but keeps them out of regular endpoints', async () => {
    await seedUser(app, { email: 'new@example.com', emailVerified: false });
    const res = await login('new@example.com').expect(200);
    expect(res.body.emailVerified).toBe(false);
    const cookie = cookieFrom(res.headers['set-cookie']);

    await api(app).get('/auth/me', cookie).expect(200);
    const blocked = await api(app).get('/protected-test', cookie).expect(403);
    expect(blocked.body.type).toBe('/problems/email-not-verified');
  });

  it('allows 5 attempts per IP and email per 15 minutes', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    for (let i = 0; i < 5; i += 1) await login('ann@example.com', 'wrong-password').expect(401);
    const limited = await login('ann@example.com').expect(429);
    expect(limited.body.type).toBe('/problems/rate-limited');
    // Another account from the same IP is not affected by this counter.
    await login('other@example.com', 'wrong-password').expect(401);
  });

  it('allows 20 attempts per IP across emails', async () => {
    for (let i = 0; i < 20; i += 1)
      await login(`user${i}@example.com`, 'wrong-password').expect(401);
    await login('user99@example.com', 'wrong-password').expect(429);
  });
});

describe('logout', () => {
  it('ends the current session and clears the cookie', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    const cookie = cookieFrom((await login('ann@example.com')).headers['set-cookie']);

    const res = await api(app).post('/auth/logout', {}, cookie).expect(204);
    expect(String(res.headers['set-cookie'])).toMatch(/^ember_session=;.*Expires=Thu, 01 Jan 1970/);
    expect(await sessionCount()).toBe(0);
    await api(app).get('/auth/me', cookie).expect(401);
  });

  it('logs out everywhere', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    const laptop = cookieFrom((await login('ann@example.com')).headers['set-cookie']);
    const phone = cookieFrom((await login('ann@example.com')).headers['set-cookie']);
    const other = await seedUser(app, { email: 'bob@example.com' });
    const bob = cookieFrom((await login(other.email)).headers['set-cookie']);

    await api(app).post('/auth/logout-all', {}, laptop).expect(204);

    await api(app).get('/auth/me', laptop).expect(401);
    await api(app).get('/auth/me', phone).expect(401);
    await api(app).get('/auth/me', bob).expect(200);
  });

  it('requires a session', async () => {
    await api(app).post('/auth/logout', {}).expect(401);
  });
});

describe('GET /api/auth/me', () => {
  it('is 401 without a session', async () => {
    const res = await api(app).get('/auth/me').expect(401);
    expect(res.body.type).toBe('/problems/unauthenticated');
  });
});
