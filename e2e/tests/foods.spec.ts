import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { createVerifiedUser, logInAs } from './users';

const CSRF = { 'X-Requested-With': 'ember' };

async function apiCreateFood(page: Page, name: string, extra: object = {}) {
  const res = await page.request.post('/api/foods', {
    headers: CSRF,
    data: {
      kind: 'FOOD',
      name,
      baseUnit: 'g',
      calories100: 73,
      protein100: 10,
      carbs100: 3.6,
      fat100: 2,
      ...extra,
    },
  });
  expect(res.status()).toBe(201);
}

const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

test('create, find, edit, archive and restore a food', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'foods');
  await logInAs(page, email);

  await page.goto('/foods');
  await expect(page.getByText('Your food library is empty.')).toBeVisible();

  // Create, with a piece size.
  await page.getByRole('link', { name: 'New food' }).first().click();
  await expect(page).toHaveURL(/\/foods\/new$/);
  await page.getByLabel('Name').fill('Egg');
  await page.getByLabel('Protein (g)').fill('12,6');
  await page.getByLabel('Carbs (g)').fill('0.7');
  await page.getByLabel('Fat (g)').fill('9.5');
  await expect(page.getByText('From macros: 139 kcal. Leave empty to use it.')).toBeVisible();
  await page.getByLabel('Label').fill('egg');
  await page.getByLabel('Size (g)').fill('60');
  await page.getByLabel('Log it by default in').selectOption({ label: 'Pieces' });
  await page.getByRole('button', { name: 'Create food' }).click();

  await expect(page).toHaveURL(/\/foods$/);
  await expect(page.getByText('Created Egg')).toBeVisible();
  await expect(row(page, 'Egg')).toContainText('139 kcal / 100 g');
  await expect(row(page, 'Egg')).toContainText('1 egg = 60 g');

  // Search.
  await apiCreateFood(page, 'Greek yogurt 2%');
  await page.reload();
  await page.getByLabel('Search').fill('YOG');
  await expect(row(page, 'Greek yogurt 2%')).toBeVisible();
  await expect(row(page, 'Egg')).toHaveCount(0);
  await page.getByLabel('Search').fill('');

  // Edit.
  await row(page, 'Egg').getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Egg' })).toBeVisible();
  await page.getByLabel('Calories (kcal)').fill('143');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Saved Egg')).toBeVisible();
  await expect(row(page, 'Egg')).toContainText('143 kcal / 100 g');

  // Archive (with confirmation): gone from the list, shown under Archived.
  await row(page, 'Egg').getByRole('link').click();
  await page.getByRole('button', { name: 'Archive' }).click();
  const dialog = page.getByRole('dialog', { name: 'Archive Egg?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Archive' }).click();
  await expect(page).toHaveURL(/\/foods$/);
  await expect(row(page, 'Greek yogurt 2%')).toBeVisible();
  await expect(row(page, 'Egg')).toHaveCount(0);

  const show = page.getByRole('group', { name: 'Show' });
  await show.getByText('Archived', { exact: true }).click();
  await row(page, 'Egg').getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('Restored Egg')).toBeVisible();
  await show.getByText('Foods', { exact: true }).click();
  await expect(row(page, 'Egg')).toBeVisible();
});

test('a search with no match offers to create the food', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'foods-create');
  await logInAs(page, email);
  await page.goto('/foods');

  await page.getByLabel('Search').fill('Banana');
  await expect(page.getByText('Nothing matches “Banana”.')).toBeVisible();
  await page.getByRole('link', { name: 'Create “Banana”' }).click();
  await expect(page).toHaveURL(/\/foods\/new\?name=Banana$/);
  await expect(page.getByLabel('Name')).toHaveValue('Banana');
});

test('a duplicate name is shown on the name field', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'foods-dup');
  await logInAs(page, email);
  await apiCreateFood(page, 'Egg');

  await page.goto('/foods/new');
  await page.getByLabel('Name').fill('egg');
  await page.getByLabel('Protein (g)').fill('12');
  await page.getByLabel('Carbs (g)').fill('1');
  await page.getByLabel('Fat (g)').fill('10');
  await page.getByRole('button', { name: 'Create food' }).click();
  await expect(page.getByText('You already have a food or recipe with this name')).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
});
