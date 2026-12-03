import { expect, test } from './fixtures';
import { createVerifiedUser } from './users';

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

test('the app can be added to the home screen without logging in first', async ({
  page,
  request,
}) => {
  await page.goto('/login');
  const head = page.locator('head');
  await expect(head.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    '/manifest.webmanifest',
  );
  await expect(head.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(head.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute(
    'content',
    'Ember',
  );
  await expect(head.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );

  // Fetched by the browser and iOS without a session: none of these may redirect to /login.
  const manifest = await request.get('/manifest.webmanifest', { maxRedirects: 0 });
  expect(manifest.status()).toBe(200);
  const { display, start_url, icons } = await manifest.json();
  expect(display).toBe('standalone');
  expect(start_url).toBe('/');
  const appleIcon = await head.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  for (const src of [appleIcon, ...icons.map((icon: { src: string }) => icon.src)]) {
    const icon = await request.get(src!, { maxRedirects: 0 });
    expect(icon.status(), src!).toBe(200);
    expect(icon.headers()['content-type'], src!).toBe('image/png');
  }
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

test('the session cookie is a __Host- cookie: Secure, HttpOnly, SameSite=Lax, Path=/', async ({
  request,
}) => {
  test.skip(!productionStack, 'production stack only');
  const { email, password } = await createVerifiedUser(request, 'cookie');
  const login = await request.post('/api/auth/login', {
    headers: { 'X-Requested-With': 'ember' },
    data: { email, password },
  });
  expect(login.status()).toBe(200);
  const cookie = login.headersArray().find((h) => h.name.toLowerCase() === 'set-cookie')?.value;
  expect(cookie).toMatch(/^__Host-ember_session=[^;]+;/);
  expect(cookie).toMatch(/; Path=\//);
  expect(cookie).toMatch(/; HttpOnly/i);
  expect(cookie).toMatch(/; Secure/i);
  expect(cookie).toMatch(/; SameSite=Lax/i);
  expect(cookie).not.toMatch(/; Domain=/i);
});

test('no API documentation is exposed', async ({ request }) => {
  for (const path of ['/api/docs', '/api/swagger', '/api/openapi.json', '/api/docs-json']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test('plain HTTP redirects to HTTPS', async ({ request }) => {
  test.skip(!productionStack, 'production stack only');
  const base = new URL(process.env.E2E_BASE_URL ?? 'https://localhost');
  const response = await request.get(`http://${base.host}/login`, { maxRedirects: 0 });
  expect([301, 308]).toContain(response.status());
  expect(response.headers()['location']).toBe(`https://${base.host}/login`);
});
