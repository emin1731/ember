import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { createVerifiedUser, logInAs } from './users';

const CSRF = { 'X-Requested-With': 'ember' };
const EGG = {
  kind: 'FOOD',
  name: 'Egg',
  baseUnit: 'g',
  calories100: 143,
  protein100: 12.6,
  carbs100: 0.7,
  fat100: 9.5,
  pieceSize: 60,
  pieceLabel: 'egg',
  defaultUnit: 'piece',
};

/** Test users are created with the UTC timezone. */
const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

async function createEgg(page: Page): Promise<string> {
  const res = await page.request.post('/api/foods', { headers: CSRF, data: EGG });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

const meal = (page: Page, name: string) => page.getByRole('region', { name });

test('log 2 eggs, edit the food, delete with undo', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'logging');
  await logInAs(page, email);
  const eggId = await createEgg(page);
  const deletes: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'DELETE' && r.url().includes('/api/entries/')) deletes.push(r.url());
  });

  await page.goto('/');
  await expect(page).toHaveURL(new RegExp(`/day/${today()}$`));
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();

  // Three interactions: "+", pick the food, confirm the quantity.
  await meal(page, 'Breakfast').getByRole('button', { name: 'Add to Breakfast' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add to Breakfast' });
  await dialog.getByLabel('Search foods').fill('egg');
  await dialog.getByRole('button', { name: /^Egg/ }).click();
  await expect(dialog.getByLabel('Quantity')).toHaveValue('1');
  await expect(dialog.getByTestId('nutrition-preview')).toContainText('86 kcal');
  await dialog.getByLabel('Quantity').fill('2');
  await expect(dialog.getByTestId('nutrition-preview')).toContainText('172 kcal');
  await dialog.getByRole('button', { name: 'Add to Breakfast' }).click();

  await expect(dialog).toBeHidden();
  await expect(meal(page, 'Breakfast')).toContainText('2 eggs · 120 g');
  await expect(page.getByTestId('calories-consumed')).toHaveText('172');

  // Editing the food afterwards does not change what was logged.
  const edited = await page.request.put(`/api/foods/${eggId}`, {
    headers: CSRF,
    data: { ...EGG, calories100: 999, pieceSize: 10 },
  });
  expect(edited.status()).toBe(200);
  await page.reload();
  await expect(meal(page, 'Breakfast')).toContainText('2 eggs · 120 g');
  await expect(page.getByTestId('calories-consumed')).toHaveText('172');

  // Delete, then undo: back at once, and no request was sent.
  await meal(page, 'Breakfast').getByRole('button', { name: /^Egg/ }).click();
  await page
    .getByRole('dialog', { name: 'Egg' })
    .getByRole('button', { name: 'Delete entry' })
    .click();
  await expect(page.getByText('Deleted Egg')).toBeVisible();
  await expect(page.getByTestId('calories-consumed')).toHaveText('0');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('calories-consumed')).toHaveText('172');
  await page.waitForTimeout(6_000);
  expect(deletes).toEqual([]);

  // Delete for real: the request goes out when the undo window closes.
  await meal(page, 'Breakfast').getByRole('button', { name: /^Egg/ }).click();
  await page
    .getByRole('dialog', { name: 'Egg' })
    .getByRole('button', { name: 'Delete entry' })
    .click();
  await expect(page.getByText('Deleted Egg')).toBeVisible();
  await expect.poll(() => deletes.length, { timeout: 10_000 }).toBe(1);
  await page.reload();
  await expect(page.getByTestId('calories-consumed')).toHaveText('0');
});

test('quick add, move to another meal, copy from yesterday', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'logging-more');
  await logInAs(page, email);
  const eggId = await createEgg(page);
  const logged = await page.request.post('/api/entries', {
    headers: CSRF,
    data: { date: yesterday(), meal: 'BREAKFAST', foodId: eggId, quantity: 1, unit: 'piece' },
  });
  expect(logged.status()).toBe(201);

  await page.goto(`/day/${today()}`);

  // Quick add.
  await meal(page, 'Snacks').getByRole('button', { name: 'Add to Snacks' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add to Snacks' });
  await dialog.getByText('Quick add', { exact: true }).click();
  await dialog.getByLabel('Label').fill('Birthday cake');
  await dialog.getByLabel('Calories (kcal)').fill('350');
  await dialog.getByRole('button', { name: 'Add' }).click();
  await expect(meal(page, 'Snacks')).toContainText('Birthday cake');
  await expect(page.getByTestId('calories-consumed')).toHaveText('350');

  // Move it to Lunch.
  await meal(page, 'Snacks')
    .getByRole('button', { name: /^Birthday cake/ })
    .click();
  const editor = page.getByRole('dialog', { name: 'Birthday cake' });
  await editor.getByLabel('Meal').selectOption('LUNCH');
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await expect(meal(page, 'Lunch')).toContainText('Birthday cake');
  await expect(meal(page, 'Snacks')).not.toContainText('Birthday cake');

  // Copy yesterday's breakfast.
  await meal(page, 'Breakfast').getByRole('button', { name: 'Breakfast options' }).click();
  await page.getByRole('menuitem', { name: 'Copy from yesterday' }).click();
  await expect(page.getByText('Copied 1 entry')).toBeVisible();
  await expect(meal(page, 'Breakfast')).toContainText('1 egg · 60 g');
  await expect(page.getByTestId('calories-consumed')).toHaveText('436'); // 350 + 85.8
});
