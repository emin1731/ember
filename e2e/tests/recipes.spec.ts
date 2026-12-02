import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { createVerifiedUser, logInAs } from './users';

const CSRF = { 'X-Requested-With': 'ember' };
const OATS = {
  kind: 'FOOD',
  name: 'Oats',
  baseUnit: 'g',
  calories100: 379,
  protein100: 13.2,
  carbs100: 67.7,
  fat100: 6.5,
};
const MILK = {
  kind: 'FOOD',
  name: 'Milk',
  baseUnit: 'ml',
  calories100: 64,
  protein100: 3.4,
  carbs100: 4.8,
  fat100: 3.6,
};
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

async function createFood(page: Page, food: object): Promise<string> {
  const res = await page.request.post('/api/foods', { headers: CSRF, data: food });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

async function addIngredient(page: Page, name: string, quantity?: string) {
  await page.getByLabel('Add ingredient').fill(name);
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  if (quantity) await page.getByLabel(`Quantity of ${name}`).fill(quantity);
}

test('build a recipe, log a serving, and see that past entries and recipes are protected', async ({
  page,
  request,
}) => {
  const { email } = await createVerifiedUser(request, 'recipes');
  await logInAs(page, email);
  const oatsId = await createFood(page, OATS);
  await createFood(page, MILK);
  const eggId = await createFood(page, EGG);

  // Build the recipe of the shared test vectors.
  await page.goto('/foods');
  await page.getByRole('link', { name: 'New recipe' }).click();
  await expect(page).toHaveURL(/\/recipes\/new$/);
  await page.getByLabel('Name', { exact: true }).fill('Morning oatmeal');
  await addIngredient(page, 'Oats', '80');
  await addIngredient(page, 'Milk', '250');
  await addIngredient(page, 'Egg');
  await expect(page.getByLabel('Quantity of Egg')).toHaveValue('1');
  await page.getByLabel('Servings').fill('2');
  await expect(page.getByText('Automatic (sum of ingredients: 390 g)')).toBeVisible();
  await page.getByLabel('Weighed after cooking').check();
  await page.getByLabel('Cooked weight (g)').fill('420');
  const totals = page.getByTestId('recipe-totals');
  await expect(totals).toContainText('Per 100 g131 kcal');
  await expect(totals).toContainText('Per serving (210 g)275 kcal');
  await expect(totals).toContainText('Total (420 g)549 kcal');
  await page.getByRole('button', { name: 'Create recipe' }).click();
  await expect(page).toHaveURL(/\/foods$/);
  await expect(page.getByText('Created Morning oatmeal')).toBeVisible();

  // Log one serving: exactly the hand-calculated 274.5 kcal, shown as 275.
  await page.goto('/');
  await page
    .getByRole('region', { name: 'Breakfast' })
    .getByRole('button', { name: 'Add to Breakfast' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Add to Breakfast' });
  await dialog.getByLabel('Search foods').fill('oatmeal');
  await dialog.getByRole('button', { name: /^Morning oatmeal/ }).click();
  await expect(dialog.getByLabel('Quantity')).toHaveValue('1');
  await expect(dialog.getByTestId('nutrition-preview')).toContainText('275 kcal');
  await dialog.getByRole('button', { name: 'Add to Breakfast' }).click();
  await expect(page.getByRole('region', { name: 'Breakfast' })).toContainText('1 serving · 210 g');
  await expect(page.getByTestId('calories-consumed')).toHaveText('275');

  // Editing an ingredient recalculates the recipe, but not what was logged.
  const updated = await page.request.put(`/api/foods/${oatsId}`, {
    headers: CSRF,
    data: { ...OATS, calories100: 400 },
  });
  expect(updated.status()).toBe(200);
  await page.goto('/foods');
  await page.getByRole('group', { name: 'Show' }).getByText('Recipes', { exact: true }).click();
  await page.getByRole('link', { name: /Morning oatmeal/ }).click();
  await expect(page.getByTestId('recipe-totals')).toContainText('Per serving (210 g)283 kcal');
  await page.goto('/');
  await expect(page.getByTestId('calories-consumed')).toHaveText('275');

  // A food a recipe uses cannot change its unit; the error links to the recipe.
  await page.goto(`/foods/${eggId}`);
  await page.getByRole('group', { name: 'Nutrition values are per' }).getByText('100 ml').click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Recipes use this food, so its unit cannot change.')).toBeVisible();
  await page.getByRole('link', { name: 'Morning oatmeal' }).click();
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/);
});
