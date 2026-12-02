import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthUser } from '../../src/auth/auth.types.js';
import { CurrentUser } from '../../src/auth/current-user.decorator.js';
import { SessionService } from '../../src/auth/session.service.js';
import { AllowUnverified } from '../../src/common/decorators.js';
import { createTestApp } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { seedUser, sessionCookieFor } from '../setup/users.js';

@Controller('session-test')
class SessionTestController {
  @Get('verified')
  verified(@CurrentUser() user: AuthUser) {
    return { id: user.id };
  }

  @Get('any')
  @AllowUnverified()
  any(@CurrentUser() user: AuthUser) {
    return { id: user.id, emailVerified: user.emailVerified };
  }
}

let app: NestExpressApplication;
let pool: pg.Pool;

const get = (path: string, cookie?: string) => {
  const req = request(app.getHttpServer()).get(`/api/session-test/${path}`);
  return cookie ? req.set('Cookie', cookie) : req;
};

function clearsCookie(setCookie: string[] | string | undefined): boolean {
  const all = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return all.some((c) => c.startsWith('ember_session=;') && /Expires=Thu, 01 Jan 1970/.test(c));
}

beforeAll(async () => {
  app = await createTestApp([SessionTestController]);
  pool = testPool();
});
afterAll(async () => {
  await pool.end();
  await app.close();
});
beforeEach(async () => {
  await truncateAll(pool);
});

describe('SessionGuard', () => {
  it('rejects requests without a session', async () => {
    const res = await get('verified').expect(401);
    expect(res.body.type).toBe('/problems/unauthenticated');
  });

  it('attaches the user for a valid session cookie', async () => {
    const user = await seedUser(app);
    const res = await get('verified', await sessionCookieFor(app, user.id)).expect(200);
    expect(res.body).toEqual({ id: user.id });
  });

  it('rejects and clears an unknown session cookie', async () => {
    const res = await get('verified', 'ember_session=not-a-real-token').expect(401);
    expect(clearsCookie(res.headers['set-cookie'])).toBe(true);
  });

  it('rejects an expired session', async () => {
    const user = await seedUser(app);
    const cookie = await sessionCookieFor(app, user.id);
    await pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second'`);
    await get('verified', cookie).expect(401);
  });

  it('does not re-send the cookie for a session extended within the last day', async () => {
    const user = await seedUser(app);
    const res = await get('verified', await sessionCookieFor(app, user.id)).expect(200);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('extends a session last extended more than a day ago and re-sends the cookie', async () => {
    const user = await seedUser(app);
    const cookie = await sessionCookieFor(app, user.id);
    await pool.query(`UPDATE sessions SET expires_at = now() + interval '28 days'`);

    const res = await get('verified', cookie).expect(200);

    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/^ember_session=[A-Za-z0-9_-]{43};/);
    expect(setCookie).toMatch(/Max-Age=259\d{4}/); // ~30 days in seconds
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    const { rows } = await pool.query<{ days: string }>(
      `SELECT round(extract(epoch FROM expires_at - now()) / 86400) AS days FROM sessions`,
    );
    expect(rows[0]!.days).toBe('30');
  });
});

describe('VerifiedGuard', () => {
  it('blocks unverified users from regular endpoints', async () => {
    const user = await seedUser(app, { emailVerified: false });
    const res = await get('verified', await sessionCookieFor(app, user.id)).expect(403);
    expect(res.body.type).toBe('/problems/email-not-verified');
  });

  it('lets unverified users call @AllowUnverified endpoints', async () => {
    const user = await seedUser(app, { emailVerified: false });
    const res = await get('any', await sessionCookieFor(app, user.id)).expect(200);
    expect(res.body).toEqual({ id: user.id, emailVerified: false });
  });
});

describe('SessionService', () => {
  it('revokes all sessions except the current one', async () => {
    const user = await seedUser(app);
    const keep = await sessionCookieFor(app, user.id);
    const other = await sessionCookieFor(app, user.id);
    const otherUser = await seedUser(app);
    const otherUsersSession = await sessionCookieFor(app, otherUser.id);

    const keepId = (await app.get(SessionService).authenticate(keep.split('=')[1]!))!.context
      .sessionId;
    await app.get(SessionService).revokeAllExcept(user.id, keepId);

    await get('verified', keep).expect(200);
    await get('verified', other).expect(401);
    await get('verified', otherUsersSession).expect(200);
  });
});
