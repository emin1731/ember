export interface MailContent {
  subject: string;
  text: string;
  html: string;
}

export interface MailMessage extends MailContent {
  to: string;
}

export interface OutgoingMail extends MailMessage {
  from: string;
}

/** Where mail goes: SMTP in production and development (Mailpit), an in-memory box in tests. */
export interface MailTransport {
  send(mail: OutgoingMail): Promise<void>;
}

export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');
