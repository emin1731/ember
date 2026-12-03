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

const registration = (email: string, overrides: object = {}) => ({
  email,
  password: 'quiet-lantern-meadow',
  displayName: 'Ann',
  timezone: 'Europe/Berlin',
  ...overrides,
});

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

describe('POST /api/auth/register', () => {
  it('creates an unverified account and emails a verification link', async () => {
    const res = await api(app)
      .post('/auth/register', registration(' Ann@Example.com '))
      .expect(202);
    expect(res.body).toEqual({ verificationRequired: true });
    expect(res.headers['set-cookie']).toBeUndefined(); // registration does not log in

    const { rows } = await pool.query(
      'SELECT email, display_name, timezone, email_verified, password_hash FROM users',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      email: 'ann@example.com',
      display_name: 'Ann',
      timezone: 'Europe/Berlin',
      email_verified: false,
    });
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);

    const [mail] = await mailbox.waitFor('ann@example.com');
    expect(mail!.subject).toBe('Confirm your email for Ember');
    expect(mail!.text).toMatch(/http:\/\/localhost:3000\/verify-email\?token=[A-Za-z0-9_-]{43}/);
  });

  it('answers exactly the same for an existing email and sends an "account exists" email', async () => {
    const existing = await seedUser(app, { email: 'taken@example.com' });

    const fresh = await api(app).post('/auth/register', registration('new@example.com'));
    const taken = await api(app).post('/auth/register', registration('Taken@example.com'));

    expect(taken.status).toBe(fresh.status);
    expect(taken.body).toEqual(fresh.body);
    expect(taken.headers['content-type']).toEqual(fresh.headers['content-type']);

    const [mail] = await mailbox.waitFor('taken@example.com');
    expect(mail!.subject).toBe('You already have an Ember account');
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [
      existing.id,
    ]);
    expect(rows[0].password_hash).toBe(existing.passwordHash); // nothing changed
    expect((await pool.query('SELECT 1 FROM users')).rowCount).toBe(2);
  });

  it('rejects common passwords and the email as password', async () => {
    const common = await api(app)
      .post('/auth/register', registration('a@example.com', { password: '1234567890' }))
      .expect(400);
    expect(common.body.errors).toEqual([
      { field: 'password', message: 'This password is too common. Choose a less predictable one' },
    ]);
    const own = await api(app)
      .post(
        '/auth/register',
        registration('long.address@example.com', { password: 'Long.Address@example.com' }),
      )
      .expect(400);
    expect(own.body.errors[0].field).toBe('password');
    expect((await pool.query('SELECT 1 FROM users')).rowCount).toBe(0);
  });

  it('validates the request body', async () => {
    const res = await api(app)
      .post('/auth/register', registration('not-an-email', { timezone: 'Nowhere/Land' }))
      .expect(400);
    const fields = res.body.errors.map((e: { field: string }) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['email', 'timezone']));
  });

  it('allows 3 registrations per email per day', async () => {
    for (let i = 0; i < 3; i += 1) {
      await api(app)
        .post('/auth/register', registration('spam@example.com'))
        .set('X-Forwarded-For', `203.0.113.${i}`)
        .expect(202);
    }
    await api(app)
      .post('/auth/register', registration('spam@example.com'))
      .set('X-Forwarded-For', '203.0.113.99')
      .expect(429);
  });
});

describe('POST /api/auth/verify-email', () => {
  it('verifies the email once', async () => {
    await api(app).post('/auth/register', registration('ann@example.com')).expect(202);
    const token = await mailbox.tokenFor('ann@example.com');

    await api(app).post('/auth/verify-email', { token }).expect(204);
    const { rows } = await pool.query('SELECT email_verified FROM users');
    expect(rows[0].email_verified).toBe(true);

    const again = await api(app).post('/auth/verify-email', { token }).expect(400);
    expect(again.body.type).toBe('/problems/invalid-token');
  });

  it('rejects unknown tokens', async () => {
    const res = await api(app)
      .post('/auth/verify-email', { token: 'x'.repeat(43) })
      .expect(400);
    expect(res.body.type).toBe('/problems/invalid-token');
  });
});

describe('POST /api/auth/resend-verification', () => {
  it('sends a new link and invalidates the old one', async () => {
    await api(app).post('/auth/register', registration('ann@example.com')).expect(202);
    const first = await mailbox.tokenFor('ann@example.com');
    const { rows } = await pool.query<{ id: string }>('SELECT id FROM users');
    const cookie = await sessionCookieFor(app, rows[0]!.id);

    await api(app).post('/auth/resend-verification', {}, cookie).expect(204);
    const second = await mailbox.tokenFor('ann@example.com', 2);

    expect(second).not.toBe(first);
    await api(app).post('/auth/verify-email', { token: first }).expect(400);
    await api(app).post('/auth/verify-email', { token: second }).expect(204);
  });

  it('does nothing for verified users', async () => {
    const user = await seedUser(app);
    await api(app)
      .post('/auth/resend-verification', {}, await sessionCookieFor(app, user.id))
      .expect(204);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mailbox.to(user.email)).toHaveLength(0);
  });

  it('requires a session', async () => {
    await api(app).post('/auth/resend-verification', {}).expect(401);
  });

  it('is limited to 3 per hour', async () => {
    const user = await seedUser(app, { emailVerified: false, password: TEST_PASSWORD });
    const cookie = await sessionCookieFor(app, user.id);
    for (let i = 0; i < 3; i += 1)
      await api(app).post('/auth/resend-verification', {}, cookie).expect(204);
    await api(app).post('/auth/resend-verification', {}, cookie).expect(429);
  });
});
