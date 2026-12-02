import type { MailContent } from './mail.types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface Section {
  greeting?: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  footer?: string;
}

/** Plain text and a minimal, inline-styled HTML version of the same message. */
function render(subject: string, { greeting, paragraphs, action, footer }: Section): MailContent {
  const text = [
    greeting,
    ...paragraphs,
    action ? `${action.label}: ${action.url}` : undefined,
    footer,
    '— Ember',
  ]
    .filter(Boolean)
    .join('\n\n');

  const p = (content: string) => `<p style="margin:0 0 16px">${escapeHtml(content)}</p>`;
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#ea580c;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${escapeHtml(action.label)}</a></p>` +
      `<p style="margin:0 0 16px;font-size:13px;color:#78716c">Or open this link: ${escapeHtml(action.url)}</p>`
    : '';
  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1c1917;line-height:1.5;max-width:520px;margin:0 auto;padding:24px">${greeting ? p(greeting) : ''}${paragraphs.map(p).join('')}${button}${footer ? `<p style="margin:0 0 16px;font-size:13px;color:#78716c">${escapeHtml(footer)}</p>` : ''}<p style="margin:0;color:#78716c">— Ember</p></body></html>`;

  return { subject, text, html };
}

export const templates = {
  verifyEmail: (name: string, url: string) =>
    render('Confirm your email for Ember', {
      greeting: `Hi ${name},`,
      paragraphs: [
        'Thanks for signing up. Please confirm your email address to start using Ember.',
      ],
      action: { label: 'Confirm email', url },
      footer:
        'This link works once and expires in 24 hours. If you did not sign up, ignore this email.',
    }),

  accountExists: (loginUrl: string, resetUrl: string) =>
    render('You already have an Ember account', {
      paragraphs: [
        'Someone tried to sign up for Ember with this email address, but it already has an account.',
        `If that was you, log in instead: ${loginUrl}`,
      ],
      action: { label: 'Reset your password', url: resetUrl },
      footer:
        'If you did not try to sign up, you can ignore this email. Your account is unchanged.',
    }),

  resetPassword: (name: string, url: string) =>
    render('Reset your Ember password', {
      greeting: `Hi ${name},`,
      paragraphs: ['We received a request to reset your password.'],
      action: { label: 'Choose a new password', url },
      footer:
        'This link works once and expires in 1 hour. If you did not ask for this, ignore this email; your password stays the same.',
    }),

  confirmEmailChange: (name: string, newEmail: string, url: string) =>
    render('Confirm your new email for Ember', {
      greeting: `Hi ${name},`,
      paragraphs: [
        `Confirm that ${newEmail} should become the email address of your Ember account.`,
      ],
      action: { label: 'Confirm new email', url },
      footer: 'This link works once and expires in 24 hours.',
    }),

  emailChangeRequested: (name: string, newEmail: string) =>
    render('Your Ember email address is being changed', {
      greeting: `Hi ${name},`,
      paragraphs: [
        `A request was made to change the email address of your Ember account to ${newEmail}. It changes only once the new address is confirmed.`,
        'If this was not you, change your password right away and log out everywhere from Settings.',
      ],
    }),
};
