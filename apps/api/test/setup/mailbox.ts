import type { MailTransport, OutgoingMail } from '../../src/mail/mail.types.js';

/** Collects mail instead of sending it. Background sends are awaited with `waitFor`. */
export class TestMailbox implements MailTransport {
  readonly sent: OutgoingMail[] = [];

  async send(mail: OutgoingMail): Promise<void> {
    this.sent.push(mail);
  }

  to(address: string): OutgoingMail[] {
    return this.sent.filter((m) => m.to === address);
  }

  async waitFor(address: string, count = 1, timeoutMs = 2_000): Promise<OutgoingMail[]> {
    const started = Date.now();
    while (this.to(address).length < count) {
      if (Date.now() - started > timeoutMs) {
        throw new Error(`Expected ${count} email(s) to ${address}, got ${this.to(address).length}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    return this.to(address);
  }

  /** The first `?token=` link in the newest email to the address. */
  async tokenFor(address: string, count = 1): Promise<string> {
    const mails = await this.waitFor(address, count);
    const match = /[?&]token=([A-Za-z0-9_-]+)/.exec(mails.at(-1)!.text);
    if (!match) throw new Error(`No token link in email to ${address}`);
    return match[1]!;
  }

  clear(): void {
    this.sent.length = 0;
  }
}
