import type { NestExpressApplication } from '@nestjs/platform-express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RateLimitStore } from '../../src/rate-limit/rate-limit.store.js';
import { createTestApp, mailboxOf } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { api } from '../setup/http.js';
import type { TestMailbox } from '../setup/mailbox.js';
import { seedUser, sessionCookieFor, TEST_PASSWORD } from '../setup/users.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let mailbox: TestMailbox;
const NEW_PASSWORD = 'amber-falcon-river';

const forgot = (email: string) => api(app).post('/auth/forgot-password', { email });
const reset = (token: string, newPassword = NEW_PASSWORD) =>
  api(app).post('/auth/reset-password', { token, newPassword });
const login = (email: string, password: string) =>
  api(app).post('/auth/login', { email, password });

beforeAll(async () => {
  app = await createTestApp();
  pool = testPool();
  mailbox = mailboxOf(app);
});
afterAll(async () => {
  await pool.end();
  await app.close();
});
beforeEach(async () => {
  await truncateAll(pool);
  mailbox.clear();
  app.get(RateLimitStore).reset();
});

describe('POST /api/auth/forgot-password', () => {
  it('emails a reset link for an existing account', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    const res = await forgot('Ann@Example.com').expect(204);
    expect(res.body).toEqual({});
    const [mail] = await mailbox.waitFor('ann@example.com');
    expect(mail!.subject).toBe('Reset your Ember password');
    expect(mail!.text).toMatch(/\/reset-password\?token=[A-Za-z0-9_-]{43}/);
  });

  it('answers the same for an unknown email and sends nothing', async () => {
    const res = await forgot('nobody@example.com').expect(204);
    expect(res.body).toEqual({});
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mailbox.sent).toHaveLength(0);
  });

  it('allows 3 requests per email per hour', async () => {
    for (let i = 0; i < 3; i += 1) await forgot('ann@example.com').expect(204);
    await forgot('ann@example.com').expect(429);
  });
});

describe('POST /api/auth/reset-password', () => {
  it('sets the new password, verifies the email and ends all sessions', async () => {
    const user = await seedUser(app, { email: 'ann@example.com', emailVerified: false });
    const session = await sessionCookieFor(app, user.id);
    await forgot('ann@example.com');
    const token = await mailbox.tokenFor('ann@example.com');

    const res = await reset(token).expect(204);

    expect(String(res.headers['set-cookie'])).toMatch(/^ember_session=;/);
    await api(app).get('/auth/me', session).expect(401);
    await login('ann@example.com', TEST_PASSWORD).expect(401);
    const ok = await login('ann@example.com', NEW_PASSWORD).expect(200);
    expect(ok.body.emailVerified).toBe(true);
  });

  it('works only once', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    await forgot('ann@example.com');
    const token = await mailbox.tokenFor('ann@example.com');
    await reset(token).expect(204);
    const again = await reset(token, 'another-strong-phrase').expect(400);
    expect(again.body.type).toBe('/problems/invalid-token');
  });

  it('expires after 1 hour', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    await forgot('ann@example.com');
    const token = await mailbox.tokenFor('ann@example.com');
    // Pretend the link was sent 61 minutes ago.
    await pool.query(
      `UPDATE auth_tokens SET created_at = now() - interval '61 minutes', expires_at = now() - interval '1 minute'`,
    );
    await reset(token).expect(400);
  });

  it('keeps the link usable when the new password is rejected', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    await forgot('ann@example.com');
    const token = await mailbox.tokenFor('ann@example.com');

    const weak = await reset(token, 'qwertyuiop').expect(400);
    expect(weak.body.errors[0].field).toBe('newPassword');
    await reset(token).expect(204);
  });

  it('invalidates earlier links when a new one is requested', async () => {
    await seedUser(app, { email: 'ann@example.com' });
    await forgot('ann@example.com');
    const first = await mailbox.tokenFor('ann@example.com');
    await forgot('ann@example.com');
    const second = await mailbox.tokenFor('ann@example.com', 2);
    await reset(first).expect(400);
    await reset(second).expect(204);
  });
});
