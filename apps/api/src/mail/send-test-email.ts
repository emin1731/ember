import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { validateEnv } from '../config/env.js';
import { createSmtpTransport } from './smtp.transport.js';

/**
 * Sends one plain email through the configured SMTP server, to check the provider settings and
 * deliverability (SPF, DKIM, DMARC) before real users sign up. On the server:
 *
 *   docker compose exec api node dist/mail/send-test-email.js you@example.com
 */
export async function sendTestEmail(to: string, raw: Record<string, unknown> = process.env) {
  const env = validateEnv(raw);
  const lines = [
    'This is a test email from Ember.',
    `Sent from ${env.APP_BASE_URL} through ${env.MAIL_HOST}:${env.MAIL_PORT} as ${env.MAIL_FROM}.`,
    'If it arrived in your inbox (not spam), email delivery is set up correctly.',
  ];
  await createSmtpTransport(env).send({
    from: env.MAIL_FROM,
    to,
    subject: 'Ember test email',
    text: lines.join('\n\n'),
    html: lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n'),
  });
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const to = z.email().safeParse(process.argv[2]);
  if (!to.success) {
    console.error('Usage: node dist/mail/send-test-email.js you@example.com');
    process.exit(1);
  }
  try {
    await sendTestEmail(to.data);
    console.log(`Sent a test email to ${to.data}. Check the inbox and the spam folder.`);
  } catch (error) {
    console.error('Sending failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
