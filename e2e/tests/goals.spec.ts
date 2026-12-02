import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { createVerifiedUser, logInAs } from './users';

const CSRF = { 'X-Requested-With': 'ember' };
/** Test users are created with the UTC timezone. */
const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const shortDate = (date: string) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

async function saveGoals(page: Page, calories: string, effectiveFrom?: string) {
  await page.goto('/goals');
  const form = page.getByRole('region', { name: 'Set goals' });
  await form.getByLabel('Calories (kcal per day)').fill(calories);
  await form.getByLabel('Protein (g)').fill('140');
  await form.getByLabel('Carbs (g)').fill('200');
  await form.getByLabel('Fat (g)').fill('70');
  if (effectiveFrom) await form.getByLabel('Effective from').fill(effectiveFrom);
  await form.getByRole('button', { name: 'Save goals' }).click();
  await expect(
    page.getByText(`Goals saved from ${shortDate(effectiveFrom ?? today())}`),
  ).toBeVisible();
}

const summary = (page: Page) => page.getByRole('region', { name: 'Daily summary' });

test('set goals, see what is left, change goals without touching past days', async ({
  page,
  request,
}) => {
  const { email } = await createVerifiedUser(request, 'goals');
  await logInAs(page, email);

  // New users are prompted.
  await page.goto('/');
  const prompt = page.getByRole('region', { name: 'Set your daily goals' });
  await expect(prompt).toBeVisible();
  await prompt.getByRole('link', { name: 'Set goals' }).click();
  await expect(page).toHaveURL(/\/goals$/);

  // Goals effective from yesterday.
  await saveGoals(page, '2000', yesterday());
  await expect(page.getByRole('region', { name: 'Current goals' })).toContainText('2,000 kcal');

  await page.goto('/');
  await expect(prompt).toHaveCount(0);
  await expect(summary(page)).toContainText('kcal eaten of 2,000');
  await expect(summary(page)).toContainText('2,000kcal left');
  await expect(page.getByRole('progressbar', { name: 'Protein' })).toBeVisible();

  // Over the goal: shown in words (and red).
  const quick = await page.request.post('/api/entries/quick', {
    headers: CSRF,
    data: { date: today(), meal: 'DINNER', name: 'Feast', calories: 2500 },
  });
  expect(quick.status()).toBe(201);
  await page.reload();
  await expect(summary(page)).toContainText('500kcal over');

  // New goals from today leave yesterday unchanged.
  await saveGoals(page, '2200');
  await page.goto('/');
  await expect(summary(page)).toContainText('kcal eaten of 2,200');
  await expect(summary(page)).toContainText('300kcal over');
  await page.goto(`/day/${yesterday()}`);
  await expect(summary(page)).toContainText('kcal eaten of 2,000');

  // Deleting today's record falls back to the earlier goals.
  await page.goto('/goals');
  await page.getByRole('button', { name: `Delete the goals from ${shortDate(today())}` }).click();
  await page
    .getByRole('dialog', { name: 'Delete these goals?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByText(`Removed the goals from ${shortDate(today())}`)).toBeVisible();
  await page.goto('/');
  await expect(summary(page)).toContainText('kcal eaten of 2,000');
});

test('"Not now" hides the goals prompt', async ({ page, request }) => {
  const { email } = await createVerifiedUser(request, 'goals-later');
  await logInAs(page, email);
  await page.goto('/');
  const prompt = page.getByRole('region', { name: 'Set your daily goals' });
  await prompt.getByRole('button', { name: 'Not now' }).click();
  await expect(prompt).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Breakfast' })).toBeVisible();
  await expect(prompt).toHaveCount(0);
  await expect(summary(page)).toContainText('No daily goal yet.');
});
