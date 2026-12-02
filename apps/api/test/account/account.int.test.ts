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

const login = (email: string, password: string) =>
  api(app).post('/auth/login', { email, password });

async function loggedIn(overrides: Parameters<typeof seedUser>[1] = {}) {
  const user = await seedUser(app, overrides);
  return { user, cookie: await sessionCookieFor(app, user.id) };
}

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

describe('PATCH /api/account', () => {
  it('updates display name and timezone', async () => {
    const { cookie } = await loggedIn();
    const res = await api(app)
      .patch('/account', { displayName: ' Ann B ', timezone: 'Pacific/Auckland' }, cookie)
      .expect(200);
    expect(res.body).toMatchObject({ displayName: 'Ann B', timezone: 'Pacific/Auckland' });
    const me = await api(app).get('/auth/me', cookie).expect(200);
    expect(me.body.timezone).toBe('Pacific/Auckland');
  });

  it('rejects an invalid timezone and an empty update', async () => {
    const { cookie } = await loggedIn();
    await api(app).patch('/account', { timezone: 'Mars/Base' }, cookie).expect(400);
    await api(app).patch('/account', {}, cookie).expect(400);
  });

  it('is not available to unverified users', async () => {
    const { cookie } = await loggedIn({ emailVerified: false });
    const res = await api(app).patch('/account', { displayName: 'X' }, cookie).expect(403);
    expect(res.body.type).toBe('/problems/email-not-verified');
  });
});

describe('POST /api/account/password', () => {
  const NEW = 'amber-falcon-river';

  it('changes the password, keeps this session and ends the others', async () => {
    const { user, cookie } = await loggedIn({ email: 'ann@example.com' });
    const otherDevice = await sessionCookieFor(app, user.id);

    await api(app)
      .post('/account/password', { currentPassword: TEST_PASSWORD, newPassword: NEW }, cookie)
      .expect(204);

    await api(app).get('/auth/me', cookie).expect(200);
    await api(app).get('/auth/me', otherDevice).expect(401);
    await login('ann@example.com', TEST_PASSWORD).expect(401);
    await login('ann@example.com', NEW).expect(200);
  });

  it('voids pending password-reset links', async () => {
    const { cookie } = await loggedIn({ email: 'ann@example.com' });
    await api(app).post('/auth/forgot-password', { email: 'ann@example.com' });
    const token = await mailbox.tokenFor('ann@example.com');
    await api(app)
      .post('/account/password', { currentPassword: TEST_PASSWORD, newPassword: NEW }, cookie)
      .expect(204);
    await api(app)
      .post('/auth/reset-password', { token, newPassword: 'x-new-strong-phrase' })
      .expect(400);
  });

  it('reports a wrong current password and a weak new one on their fields', async () => {
    const { cookie } = await loggedIn();
    const wrong = await api(app)
      .post('/account/password', { currentPassword: 'nope-nope-nope', newPassword: NEW }, cookie)
      .expect(400);
    expect(wrong.body.errors).toEqual([
      { field: 'currentPassword', message: 'Incorrect password' },
    ]);
    const weak = await api(app)
      .post(
        '/account/password',
        { currentPassword: TEST_PASSWORD, newPassword: '1234567890' },
        cookie,
      )
      .expect(400);
    expect(weak.body.errors[0].field).toBe('newPassword');
  });

  it('limits password checks to 10 per 15 minutes', async () => {
    const { cookie } = await loggedIn();
    for (let i = 0; i < 10; i += 1) {
      await api(app)
        .post(
          '/account/password',
          { currentPassword: `guess-${i}-guess`, newPassword: NEW },
          cookie,
        )
        .expect(400);
    }
    await api(app)
      .post('/account/password', { currentPassword: TEST_PASSWORD, newPassword: NEW }, cookie)
      .expect(429);
  });
});

describe('email change', () => {
  it('changes the email only after the new address is confirmed', async () => {
    const { cookie } = await loggedIn({ email: 'old@example.com' });

    await api(app)
      .post('/account/email', { newEmail: 'New@Example.com', password: TEST_PASSWORD }, cookie)
      .expect(202);

    const [notice] = await mailbox.waitFor('old@example.com');
    expect(notice!.subject).toBe('Your Ember email address is being changed');
    expect(notice!.text).toContain('new@example.com');
    const token = await mailbox.tokenFor('new@example.com');
    expect((await api(app).get('/auth/me', cookie)).body.email).toBe('old@example.com');

    await api(app).post('/account/email/confirm', { token }).expect(204);

    expect((await api(app).get('/auth/me', cookie)).body.email).toBe('new@example.com');
    await login('new@example.com', TEST_PASSWORD).expect(200);
    await login('old@example.com', TEST_PASSWORD).expect(401);
    await api(app).post('/account/email/confirm', { token }).expect(400); // single use
  });

  it('answers the same for a taken address and only tells that address', async () => {
    await seedUser(app, { email: 'taken@example.com' });
    const { cookie } = await loggedIn({ email: 'me@example.com' });

    await api(app)
      .post('/account/email', { newEmail: 'taken@example.com', password: TEST_PASSWORD }, cookie)
      .expect(202);

    const [mail] = await mailbox.waitFor('taken@example.com');
    expect(mail!.subject).toBe('You already have an Ember account');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mailbox.to('me@example.com')).toHaveLength(0);
    expect(
      (await pool.query(`SELECT 1 FROM auth_tokens WHERE type = 'CHANGE_EMAIL'`)).rowCount,
    ).toBe(0);
  });

  it('fails cleanly if the new address was registered after the link was sent', async () => {
    const { cookie } = await loggedIn({ email: 'me@example.com' });
    await api(app)
      .post('/account/email', { newEmail: 'race@example.com', password: TEST_PASSWORD }, cookie)
      .expect(202);
    const token = await mailbox.tokenFor('race@example.com');
    await seedUser(app, { email: 'race@example.com' });

    const res = await api(app).post('/account/email/confirm', { token }).expect(400);
    expect(res.body.type).toBe('/problems/invalid-token');
    expect((await api(app).get('/auth/me', cookie)).body.email).toBe('me@example.com');
  });

  it('requires the password and a different address', async () => {
    const { cookie } = await loggedIn({ email: 'me@example.com' });
    const wrong = await api(app)
      .post('/account/email', { newEmail: 'x@example.com', password: 'wrong-wrong' }, cookie)
      .expect(400);
    expect(wrong.body.errors[0].field).toBe('password');
    const same = await api(app)
      .post('/account/email', { newEmail: 'ME@example.com', password: TEST_PASSWORD }, cookie)
      .expect(400);
    expect(same.body.errors[0].field).toBe('newEmail');
  });

  it('is limited to 3 requests per hour', async () => {
    const { cookie } = await loggedIn();
    for (let i = 0; i < 3; i += 1) {
      await api(app)
        .post('/account/email', { newEmail: `n${i}@example.com`, password: TEST_PASSWORD }, cookie)
        .expect(202);
    }
    await api(app)
      .post('/account/email', { newEmail: 'n9@example.com', password: TEST_PASSWORD }, cookie)
      .expect(429);
  });
});

describe('DELETE /api/account', () => {
  it('deletes the account and everything with it', async () => {
    const { user, cookie } = await loggedIn({ email: 'ann@example.com' });
    await api(app).post('/auth/forgot-password', { email: 'ann@example.com' });
    await mailbox.waitFor('ann@example.com');

    const res = await api(app).delete('/account', { password: TEST_PASSWORD }, cookie).expect(204);

    expect(String(res.headers['set-cookie'])).toMatch(/^ember_session=;/);
    for (const table of ['users', 'sessions', 'auth_tokens']) {
      const { rowCount } = await pool.query(
        `SELECT 1 FROM ${table} WHERE ${table === 'users' ? 'id' : 'user_id'} = $1`,
        [user.id],
      );
      expect(rowCount, table).toBe(0);
    }
    await api(app).get('/auth/me', cookie).expect(401);
    await login('ann@example.com', TEST_PASSWORD).expect(401);
  });

  it('requires the password', async () => {
    const { cookie } = await loggedIn();
    const res = await api(app).delete('/account', { password: 'wrong-wrong' }, cookie).expect(400);
    expect(res.body.errors[0]).toEqual({ field: 'password', message: 'Incorrect password' });
  });

  it('is available to unverified users', async () => {
    const { cookie } = await loggedIn({ emailVerified: false });
    await api(app).delete('/account', { password: TEST_PASSWORD }, cookie).expect(204);
  });
});
