import nodemailer from 'nodemailer';
import type { Env } from '../config/env.js';
import type { MailTransport, OutgoingMail } from './mail.types.js';

export function createSmtpTransport(
  env: Pick<Env, 'MAIL_HOST' | 'MAIL_PORT' | 'MAIL_USERNAME' | 'MAIL_PASSWORD'>,
): MailTransport {
  const transporter = nodemailer.createTransport({
    host: env.MAIL_HOST,
    port: env.MAIL_PORT,
    // Port 465 is implicit TLS; other ports upgrade with STARTTLS when the server offers it.
    secure: env.MAIL_PORT === 465,
    auth: env.MAIL_USERNAME ? { user: env.MAIL_USERNAME, pass: env.MAIL_PASSWORD } : undefined,
  });
  return {
    async send(mail: OutgoingMail) {
      await transporter.sendMail(mail);
    },
  };
}
