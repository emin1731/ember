import { expect, test } from './fixtures';

/** CSP without 'unsafe-eval' and Caddy's headers exist only on the production stack, not `pnpm dev`. */
const productionStack = (process.env.E2E_BASE_URL ?? 'https://localhost').startsWith('https://');

test('the app opens on the login page under a nonce-based CSP', async ({ page }) => {
  test.skip(!productionStack, 'production stack only');
  const response = await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  expect(response?.status()).toBe(200);

  const csp = (await response?.headerValue('content-security-policy')) ?? '';
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(csp).not.toContain('unsafe-eval');

  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
});

test('every page response has a different nonce', async ({ request }) => {
  const nonceOf = async () =>
    /'nonce-([^']+)'/.exec(
      (await request.get('/login')).headers()['content-security-policy'] ?? '',
    )?.[1];
  const [a, b] = [await nonceOf(), await nonceOf()];
  expect(a).toBeTruthy();
  expect(a).not.toBe(b);
});

test('Caddy adds the security headers', async ({ request }) => {
  test.skip(!productionStack, 'production stack only');
  const headers = (await request.get('/login')).headers();
  expect(headers['strict-transport-security']).toContain('max-age=31536000');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['server']).toBeUndefined();
});

test('the API is served under /api with a locked-down CSP', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
  expect(response.headers()['content-security-policy']).toBe(
    "default-src 'none';frame-ancestors 'none'",
  );
});

test('unknown API routes return problem details, not the web app', async ({ request }) => {
  const response = await request.get('/api/does-not-exist');
  expect(response.status()).toBe(404);
  expect(response.headers()['content-type']).toContain('application/problem+json');
  expect((await response.json()).type).toBe('/problems/not-found');
});
