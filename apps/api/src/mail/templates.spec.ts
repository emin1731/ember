import { describe, expect, it } from 'vitest';
import { templates } from './templates.js';

describe('mail templates', () => {
  it('puts the action link in both text and HTML', () => {
    const mail = templates.verifyEmail('Ann', 'https://ember.test/verify-email?token=abc');
    expect(mail.subject).toBe('Confirm your email for Ember');
    expect(mail.text).toContain('Confirm email: https://ember.test/verify-email?token=abc');
    expect(mail.html).toContain('href="https://ember.test/verify-email?token=abc"');
  });

  it('escapes user-controlled text in HTML', () => {
    const mail = templates.resetPassword('<script>alert(1)</script>', 'https://ember.test/x');
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(mail.text).toContain('Hi <script>alert(1)</script>,');
  });

  it('never mentions a token in the change notice to the old address', () => {
    const mail = templates.emailChangeRequested('Ann', 'new@example.com');
    expect(mail.text).toContain('new@example.com');
    expect(mail.text).not.toMatch(/token=/);
  });
});
