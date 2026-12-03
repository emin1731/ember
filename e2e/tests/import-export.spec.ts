import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { createVerifiedUser, logInAs } from './users';

const CSRF = { 'X-Requested-With': 'ember' };
const today = () => new Date().toISOString().slice(0, 10);

const FILE = {
  version: 1,
  foods: [
    { name: 'Skyr', per: '100g', calories: 63, protein: 11, carbs: 4, fat: 0.2 },
    { name: 'EGG', per: '100g', calories: 150, protein: 13, carbs: 1, fat: 10 },
    { name: 'Cup of tea', per: 'cup', calories: 1, protein: 0, carbs: 0, fat: 0 },
  ],
};

test('import with a preview, export, and import the export into a new account', async ({
  page,
}, testInfo) => {
  const { email } = await createVerifiedUser(page.request, 'import');
  await logInAs(page, email);
  const egg = await page.request.post('/api/foods', {
    headers: CSRF,
    data: {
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
    },
  });
  expect(egg.status()).toBe(201);

  // Paste a file: one new food, one duplicate (different case), one invalid item.
  await page.goto('/foods');
  await page.getByRole('link', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Import foods' })).toBeVisible();
  await page.getByLabel('Or paste JSON').fill(JSON.stringify(FILE, null, 2));
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.locator('summary')).toHaveText([
    'New (1)',
    'Already in your library (1)',
    'Invalid (1)',
  ]);
  await expect(page.getByText('Item 3: Cup of tea')).toBeVisible();
  await expect(page.getByRole('row', { name: /Calories/ })).toContainText('143 kcal');
  await page.screenshot({ path: testInfo.outputPath('import-preview.png'), fullPage: true });

  // Skip (the default) imports only the new food.
  await page.getByRole('button', { name: 'Import 1 food' }).click();
  const result = page.getByRole('region', { name: 'Import result' });
  await expect(result).toContainText('Created1');
  await expect(result).toContainText('Skipped1');
  await expect(result).toContainText('Invalid1');
  await result.getByRole('link', { name: 'Go to Foods' }).click();
  await expect(page.getByRole('link', { name: /^Skyr/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Egg/ })).toContainText('143 kcal');

  // Export the library.
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(`ember-foods-${today()}.json`);
  const path = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(path);
  const exported = JSON.parse(await readFile(path, 'utf8'));
  expect(exported.foods.map((f: { name: string }) => f.name)).toEqual(['Egg', 'Skyr']);

  // A new account imports that file as it is.
  const second = await createVerifiedUser(page.request, 'import-new');
  await logInAs(page, second.email);
  await page.goto('/foods/import');
  await page.getByLabel('JSON file').setInputFiles(path);
  await expect(page.getByLabel('Or paste JSON')).toHaveAttribute(
    'placeholder',
    `Using ember-foods-${today()}.json`,
  );
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.locator('summary')).toHaveText([
    'New (2)',
    'Already in your library (0)',
    'Invalid (0)',
  ]);
  await page.getByRole('button', { name: 'Import 2 foods' }).click();
  await expect(page.getByRole('region', { name: 'Import result' })).toContainText('Created2');
  await page.goto('/foods');
  await expect(page.getByRole('link', { name: /^Egg/ })).toContainText('143 kcal');
  await expect(page.getByRole('link', { name: /^Skyr/ })).toBeVisible();
});
