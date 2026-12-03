import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppConfig } from '../../src/config/app-config.js';
import type { Env } from '../../src/config/env.js';
import { RateLimitStore } from '../../src/rate-limit/rate-limit.store.js';
import { createTestApp, mailboxOf } from '../setup/app.js';
import { testPool, truncateAll } from '../setup/db.js';
import { api, cookieFrom } from '../setup/http.js';
import type { TestMailbox } from '../setup/mailbox.js';
import { seedUser, TEST_PASSWORD } from '../setup/users.js';

let app: NestExpressApplication;
let pool: pg.Pool;
let mailbox: TestMailbox;

const PASSWORD = 'quiet-lantern-meadow';
const registration = (email: string) => ({
  email,
  password: PASSWORD,
  displayName: 'Ann',
  timezone: 'UTC',
});

/** The real config, except EMAIL_VERIFICATION=off. */
function configWithVerificationOff(config: ConfigService<Env, true>): AppConfig {
  const appConfig = new AppConfig(config);
  const get = appConfig.get.bind(appConfig);
  appConfig.get = ((key: keyof Env) =>
    key === 'EMAIL_VERIFICATION' ? 'off' : get(key)) as AppConfig['get'];
  return appConfig;
}

beforeAll(async () => {
  app = await createTestApp([], (builder) =>
    builder
      .overrideProvider(AppConfig)
      .useFactory({ factory: configWithVerificationOff, inject: [ConfigService] }),
  );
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

describe('EMAIL_VERIFICATION=off', () => {
  it('creates a verified account without sending a confirmation email', async () => {
    const res = await api(app).post('/auth/register', registration('ann@example.com')).expect(202);
    expect(res.body).toEqual({ verificationRequired: false });
    expect(res.headers['set-cookie']).toBeUndefined();

    const { rows } = await pool.query('SELECT email_verified FROM users');
    expect(rows).toEqual([{ email_verified: true }]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mailbox.sent).toEqual([]);
  });

  it('lets the new account log in and use the app right away', async () => {
    await api(app).post('/auth/register', registration('ann@example.com')).expect(202);
    const login = await api(app)
      .post('/auth/login', { email: 'ann@example.com', password: PASSWORD })
      .expect(200);
    expect(login.body.emailVerified).toBe(true);
    const cookie = cookieFrom(login.headers['set-cookie']);
    await api(app).get('/goals', cookie).expect(200);
  });

  it('still answers the same way for a taken email, without changing that account', async () => {
    const existing = await seedUser(app, { email: 'taken@example.com' });
    const res = await api(app)
      .post('/auth/register', registration('taken@example.com'))
      .expect(202);
    expect(res.body).toEqual({ verificationRequired: false });
    const { rows } = await pool.query('SELECT id FROM users');
    expect(rows).toEqual([{ id: existing.id }]);
    // The new password does not work: the account keeps its own.
    await api(app)
      .post('/auth/login', { email: 'taken@example.com', password: PASSWORD })
      .expect(401);
  });

  it('lets accounts made while verification was required in, by verifying them on login', async () => {
    const pending = await seedUser(app, { email: 'pending@example.com', emailVerified: false });
    const login = await api(app)
      .post('/auth/login', { email: 'pending@example.com', password: TEST_PASSWORD })
      .expect(200);
    expect(login.body.emailVerified).toBe(true);
    const { rows } = await pool.query('SELECT email_verified FROM users WHERE id = $1', [
      pending.id,
    ]);
    expect(rows[0].email_verified).toBe(true);
    await api(app).get('/goals', cookieFrom(login.headers['set-cookie'])).expect(200);
  });
});
