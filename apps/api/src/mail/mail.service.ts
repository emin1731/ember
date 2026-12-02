import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';
import { MAIL_TRANSPORT, type MailMessage, type MailTransport } from './mail.types.js';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
    private readonly config: AppConfig,
  ) {}

  /** An absolute link into the web app, e.g. `link('/verify-email', { token })`. */
  link(path: string, params: Record<string, string> = {}): string {
    const url = new URL(path, this.config.get('APP_BASE_URL'));
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url.toString();
  }

  send(message: MailMessage): Promise<void> {
    return this.transport.send({ ...message, from: this.config.get('MAIL_FROM') });
  }

  /**
   * Sends without making the request wait. Auth flows use this so response times don't depend on
   * whether an email was sent (which would reveal whether an account exists). Failures are logged
   * without the message body, which contains tokens.
   */
  sendInBackground(message: MailMessage): void {
    this.send(message).catch((error: unknown) => {
      this.logger.error({ subject: message.subject, err: error }, 'Sending email failed');
    });
  }
}
