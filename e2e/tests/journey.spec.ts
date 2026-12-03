import { expect, test } from './fixtures';
import { linkFromEmail, uniqueEmail } from './mailpit';

/**
 * The launch journey from spec §12, through the UI only: register → verify → goals → food →
 * log 2 eggs → totals → undo a delete → stats. Runs on desktop and mobile; the fixture fails it
 * on any CSP violation.
 */
test('a new user goes from registration to stats', async ({ page, request }) => {
  const email = uniqueEmail('journey');
  const password = 'copper-meadow-lantern';

  // Register and confirm the email.
  await page.goto('/register');
  await page.getByLabel('Name').fill('Ann');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  await page.goto(await linkFromEmail(request, email, 'Confirm your email', '/verify-email'));
  await expect(page.getByText('Your email is confirmed')).toBeVisible();

  // Log in: an empty dashboard asks for goals.
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/day\/\d{4}-\d{2}-\d{2}$/);
  const today = page.url().slice(-10);
  const prompt = page.getByRole('region', { name: 'Set your daily goals' });
  await prompt.getByRole('link', { name: 'Set goals' }).click();

  // Goals.
  const goals = page.getByRole('region', { name: 'Set goals' });
  await goals.getByLabel('Calories (kcal per day)').fill('2000');
  await goals.getByLabel('Protein (g)').fill('140');
  await goals.getByLabel('Carbs (g)').fill('200');
  await goals.getByLabel('Fat (g)').fill('70');
  await goals.getByRole('button', { name: 'Save goals' }).click();
  await expect(page.getByRole('region', { name: 'Current goals' })).toContainText('2,000 kcal');

  // A food with a piece size.
  await page.goto('/foods/new');
  await page.getByLabel('Name').fill('Egg');
  await page.getByLabel('Calories (kcal)').fill('143');
  await page.getByLabel('Protein (g)').fill('12.6');
  await page.getByLabel('Carbs (g)').fill('0.7');
  await page.getByLabel('Fat (g)').fill('9.5');
  await page.getByLabel('Label').fill('egg');
  await page.getByLabel('Size (g)').fill('60');
  await page.getByLabel('Log it by default in').selectOption({ label: 'Pieces' });
  await page.getByRole('button', { name: 'Create food' }).click();
  await expect(page.getByText('Created Egg')).toBeVisible();

  // Log 2 eggs to breakfast: 2 × 60 g at 143 kcal / 100 g = 171.6 → 172 kcal.
  await page.goto(`/day/${today}`);
  const breakfast = page.getByRole('region', { name: 'Breakfast' });
  await breakfast.getByRole('button', { name: 'Add to Breakfast' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add to Breakfast' });
  await dialog.getByLabel('Search foods').fill('egg');
  await dialog.getByRole('button', { name: /^Egg/ }).click();
  await dialog.getByLabel('Quantity').fill('2');
  await dialog.getByRole('button', { name: 'Add to Breakfast' }).click();
  await expect(breakfast).toContainText('2 eggs · 120 g');
  const consumed = page.getByTestId('calories-consumed');
  await expect(consumed).toHaveText('172');
  await expect(page.getByRole('region', { name: 'Daily summary' })).toContainText('1,828');

  // Delete, then undo: the entry is back and stays after a reload.
  await breakfast.getByRole('button', { name: /^Egg/ }).click();
  await page
    .getByRole('dialog', { name: 'Egg' })
    .getByRole('button', { name: 'Delete entry' })
    .click();
  await expect(consumed).toHaveText('0');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(consumed).toHaveText('172');
  await page.reload();
  await expect(consumed).toHaveText('172');

  // Stats: today's 172 kcal against the 2,000 goal.
  await page.getByRole('link', { name: 'Stats' }).first().click();
  const summary = page.getByRole('region', { name: 'Summary' });
  await expect(summary).toContainText('172 kcal');
  await expect(summary).toContainText('Goal 2,000 kcal');
  await expect(summary).toContainText('1 of 7 days');
  await expect(summary).toContainText('0 of 1 day');
  await expect(
    page.locator('[data-testid="calories-chart"] .calories-bar .recharts-bar-rectangle'),
  ).toHaveCount(1);
});
