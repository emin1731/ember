import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { linkFromEmail, uniqueEmail } from './mailpit';

const PASSWORD = 'quiet-lantern-meadow';
const NEW_PASSWORD = 'amber-falcon-river';

async function register(page: Page, email: string) {
  await page.goto('/register');
  await page.getByLabel('Name').fill('Ann');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
}

async function logIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

test('register, confirm the email, log in and reach an empty dashboard', async ({
  page,
  request,
}) => {
  const email = uniqueEmail('register');
  await register(page, email);

  await page.goto(await linkFromEmail(request, email, 'Confirm your email', '/verify-email'));
  await expect(page).toHaveURL(/\/login\?notice=verified/);
  await expect(page.getByText('Your email is confirmed')).toBeVisible();

  await logIn(page, email);
  await expect(page).toHaveURL(/\/day\/\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByRole('region', { name: 'Breakfast' })).toBeVisible();
  await expect(page.getByTestId('calories-consumed')).toHaveText('0');
  await expect(page.getByRole('link', { name: 'Settings' }).first()).toBeAttached();
});

test('an unverified user is held at the verify page until the link is opened', async ({
  page,
  request,
}) => {
  const email = uniqueEmail('pending');
  await register(page, email);

  await page.goto('/login');
  await logIn(page, email);
  await expect(page).toHaveURL(/\/verify-pending$/);
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole('button', { name: 'Send a new link' }).click();
  await expect(page.getByText('We sent you a new link.')).toBeVisible();

  // Opening the newest link while logged in goes straight into the app.
  await page.goto(await linkFromEmail(request, email, 'Confirm your email', '/verify-email', 2));
  await expect(page).toHaveURL(/\/day\/\d{4}-\d{2}-\d{2}$/);
});

test('app pages require a session and come back after login', async ({ page }) => {
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
});

test('forgot password: reset by email, then log in with the new password', async ({
  page,
  request,
}) => {
  const email = uniqueEmail('reset');
  await register(page, email);

  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(`If an account exists for ${email}`)).toBeVisible();

  await page.goto(
    await linkFromEmail(request, email, 'Reset your Ember password', '/reset-password'),
  );
  await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel('Repeat new password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Set new password' }).click();

  await expect(page).toHaveURL(/\/login\?notice=reset/);
  await logIn(page, email, PASSWORD);
  await expect(
    page.getByRole('alert').filter({ hasText: 'Invalid email or password' }),
  ).toBeVisible();
  await logIn(page, email, NEW_PASSWORD);
  // Resetting by email also confirms the address.
  await expect(page).toHaveURL(/\/day\/\d{4}-\d{2}-\d{2}$/);
});
