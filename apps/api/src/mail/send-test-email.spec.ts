import { afterEach, describe, expect, it, vi } from 'vitest';

const sendMail = vi.fn();
vi.mock('nodemailer', () => ({ default: { createTransport: vi.fn(() => ({ sendMail })) } }));

const { sendTestEmail } = await import('./send-test-email.js');
const nodemailer = (await import('nodemailer')).default;

const ENV = {
  DATABASE_URL: 'postgres://ember:x@db:5432/ember',
  APP_BASE_URL: 'https://ember.example.com',
  MAIL_HOST: 'smtp.example.com',
  MAIL_PORT: '587',
  MAIL_USERNAME: 'user',
  MAIL_PASSWORD: 'secret',
  MAIL_FROM: 'Ember <no-reply@example.com>',
};

afterEach(() => vi.clearAllMocks());

describe('sendTestEmail', () => {
  it('sends one plain email with the configured sender and SMTP settings', async () => {
    await sendTestEmail('me@example.org', ENV);
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'smtp.example.com', port: 587, secure: false }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Ember <no-reply@example.com>',
        to: 'me@example.org',
        subject: 'Ember test email',
      }),
    );
    expect(sendMail.mock.calls[0]![0].text).toContain('https://ember.example.com');
  });

  it('refuses to run with an invalid environment', async () => {
    await expect(sendTestEmail('me@example.org', { ...ENV, MAIL_HOST: '' })).rejects.toThrow(
      /Invalid environment/,
    );
    expect(sendMail).not.toHaveBeenCalled();
  });
});
