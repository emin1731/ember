import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MailService } from '../src/mail/mail.service.js';
import { createTestApp, mailboxOf } from './setup/app.js';

describe('MailService', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('builds absolute links from APP_BASE_URL', () => {
    expect(app.get(MailService).link('/verify-email', { token: 'a-b_c' })).toBe(
      'http://localhost:3000/verify-email?token=a-b_c',
    );
  });

  it('sends from MAIL_FROM', async () => {
    app
      .get(MailService)
      .sendInBackground({ to: 'x@example.test', subject: 'Hi', text: 't', html: 'h' });
    const [mail] = await mailboxOf(app).waitFor('x@example.test');
    expect(mail).toMatchObject({ from: 'Ember <no-reply@ember.test>', subject: 'Hi' });
  });
});
