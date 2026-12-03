import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { linkFromEmail, uniqueEmail } from './mailpit';
import { createVerifiedUser, logInAs, PASSWORD } from './users';

const NEW_PASSWORD = 'amber-falcon-river';

test('change name and timezone', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'profile');
  await logInAs(page, email);
  await page.goto('/settings');

  await page.getByLabel('Name').fill('Ann B');
  await page.getByLabel('Timezone').selectOption('Pacific/Auckland');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Name')).toHaveValue('Ann B');
  await expect(page.getByLabel('Timezone')).toHaveValue('Pacific/Auckland');
});

test('change password: this device stays logged in, others are logged out', async ({
  page,
  browser,
  request,
}) => {
  const { email } = await createVerifiedUser(request, 'password');
  await logInAs(page, email);
  const otherDevice = await browser.newContext({ ignoreHTTPSErrors: true });
  const otherPage = await otherDevice.newPage();
  await logInAs(otherPage, email);

  await page.goto('/settings');
  const section = page.getByRole('region', { name: 'Password' });
  await section.getByLabel('Current password').fill(PASSWORD);
  await section.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
  await section.getByLabel('Repeat new password').fill(NEW_PASSWORD);
  await section.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Your other devices have been logged out.')).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/settings$/);
  await otherPage.goto('/settings');
  await expect(otherPage).toHaveURL(/\/login\?next=%2Fsettings$/);
  await otherDevice.close();
});

test('change email after confirming the new address', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'email');
  const newEmail = uniqueEmail('email-new');
  await logInAs(page, email);
  await page.goto('/settings');

  const section = page.getByRole('region', { name: 'Email' });
  await section.getByLabel('New email').fill(newEmail);
  await section.getByLabel('Current password').fill(PASSWORD);
  await section.getByRole('button', { name: 'Change email' }).click();
  await expect(page.getByText(`We sent a confirmation link to ${newEmail}`)).toBeVisible();

  await page.goto(
    await linkFromEmail(request, newEmail, 'Confirm your new email', '/confirm-email'),
  );
  await expect(page.getByText('Your email address has been changed.')).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByText(`Current email: ${newEmail}`)).toBeVisible();
});

test('log out and log out everywhere', async ({ page, browser, request }) => {
  const { email } = await createVerifiedUser(request, 'logout');
  await logInAs(page, email);
  const otherDevice = await browser.newContext({ ignoreHTTPSErrors: true });
  const otherPage = await otherDevice.newPage();
  await logInAs(otherPage, email);

  await otherPage.goto('/settings');
  await otherPage.getByRole('button', { name: 'Log out everywhere' }).click();
  await expect(otherPage).toHaveURL(/\/login\?notice=logged-out$/);
  await expect(otherPage.getByText('You have been logged out.')).toBeVisible();

  await page.goto('/settings');
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
  await otherDevice.close();
});

test('delete the account', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'delete');
  await logInAs(page, email);
  await page.goto('/settings');

  const section = page.getByRole('region', { name: 'Delete account' });
  await section.getByRole('button', { name: 'Delete my account…' }).click();
  await section.getByLabel('Password').fill(PASSWORD);
  await section.getByRole('button', { name: 'Delete my account', exact: true }).click();

  await expect(page).toHaveURL(/\/login\?notice=deleted$/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Invalid email or password' }),
  ).toBeVisible();
});

test('export my data from settings', async ({ page }, testInfo) => {
  const { email } = await createVerifiedUser(page.request, 'export');
  await logInAs(page, email);
  const food = await page.request.post('/api/foods', {
    headers: { 'X-Requested-With': 'ember' },
    data: { kind: 'FOOD', name: 'Skyr', baseUnit: 'g', protein100: 11, carbs100: 4, fat100: 0.2 },
  });
  expect(food.status()).toBe(201);

  await page.goto('/settings');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data' }).click();
  const download = await downloading;
  const today = new Date().toISOString().slice(0, 10);
  expect(download.suggestedFilename()).toBe(`ember-account-${today}.json`);
  const path = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(path);
  const data = JSON.parse(await readFile(path, 'utf8'));
  expect(data).toMatchObject({ format: 'ember-account', version: 1, profile: { email } });
  expect(data.foods.map((f: { name: string }) => f.name)).toEqual(['Skyr']);
});
