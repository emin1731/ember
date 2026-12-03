import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { linkFromEmail, uniqueEmail } from './mailpit';

export const PASSWORD = 'quiet-lantern-meadow';
const CSRF = { 'X-Requested-With': 'ember' };

/** Registers and verifies an account through the API (fast setup for tests that aren't about signup). */
export async function createVerifiedUser(request: APIRequestContext, label: string) {
  const email = uniqueEmail(label);
  const registered = await request.post('/api/auth/register', {
    headers: CSRF,
    data: { email, password: PASSWORD, displayName: 'Ann', timezone: 'UTC' },
  });
  expect(registered.status()).toBe(202);
  // Without email verification the account is ready at once.
  if (!(await registered.json()).verificationRequired) return { email, password: PASSWORD };
  const link = await linkFromEmail(request, email, 'Confirm your email', '/verify-email');
  const token = new URL(link, 'http://x').searchParams.get('token');
  const verified = await request.post('/api/auth/verify-email', { headers: CSRF, data: { token } });
  expect(verified.status()).toBe(204);
  return { email, password: PASSWORD };
}

/** Logs the page's browser context in (page.request shares its cookies). */
export async function logInAs(page: Page, email: string, password = PASSWORD) {
  const res = await page.request.post('/api/auth/login', {
    headers: CSRF,
    data: { email, password },
  });
  expect(res.status()).toBe(200);
}
