import { expect, test } from './fixtures';
import { createVerifiedUser, logInAs } from './users';

const CSRF = { 'X-Requested-With': 'ember' };
/** Test users are created with the UTC timezone. */
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

test('stats: week, month and 3-month views, with bars that open the day', async ({
  page,
}, testInfo) => {
  const { email } = await createVerifiedUser(page.request, 'stats');
  await logInAs(page, email);

  // A goal from 2 days ago: today within it, yesterday over it, 3 days ago before any goal.
  const goal = await page.request.put('/api/goals', {
    headers: CSRF,
    data: { effectiveFrom: daysAgo(2), calories: 2000, protein: 140, carbs: 200, fat: 70 },
  });
  expect(goal.status()).toBe(200);
  for (const [date, calories] of [
    [daysAgo(0), 2100],
    [daysAgo(1), 2500],
    [daysAgo(3), 1500],
  ] as const) {
    const res = await page.request.post('/api/entries/quick', {
      headers: CSRF,
      data: { date, meal: 'LUNCH', name: 'Lunch', calories, protein: 100 },
    });
    expect(res.status()).toBe(201);
  }

  await page.goto('/stats');
  await expect(page.getByRole('heading', { name: 'Statistics' })).toBeVisible();
  const summary = page.getByRole('region', { name: 'Summary' });
  await expect(summary).toContainText('2,033 kcal');
  await expect(summary).toContainText('3 of 7 days');
  await expect(summary).toContainText('1 of 2 days');
  const bars = page.locator('[data-testid="calories-chart"] .calories-bar .recharts-bar-rectangle');
  await expect(bars).toHaveCount(3);
  // Goal marks on the three days that have a goal.
  const goalMarks = page.locator('[data-testid="calories-chart"] .goal-mark');
  await expect(goalMarks).toHaveCount(3);
  await page.screenshot({ path: testInfo.outputPath('stats-week.png'), fullPage: true });

  // The over-goal day is labelled in words in the table.
  await page.getByText('Show as a table').click();
  const table = page.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(8);
  await expect(table.getByRole('row').nth(6)).toContainText('Over goal');

  // Tap yesterday's bar → its dashboard.
  await bars.nth(1).click();
  await expect(page).toHaveURL(new RegExp(`/day/${daysAgo(1)}$`));

  // 3 Months: 13 weekly bars at most; this data falls into the last week only.
  await page.goto('/stats');
  await page.getByText('3 Months').click();
  await expect(page).toHaveURL(new RegExp(`/stats\\?period=3m&end=${daysAgo(0)}$`));
  await expect(bars).toHaveCount(1);
  await expect(goalMarks).toHaveCount(1);
  await page.getByText('Show as a table').click();
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(14);
  await page.screenshot({ path: testInfo.outputPath('stats-3m.png'), fullPage: true });

  // Tap the week bar → the Week view ending on that week's last day.
  await bars.first().click();
  await expect(page).toHaveURL(new RegExp(`/stats\\?period=week&end=${daysAgo(0)}$`));

  // Month, then one period back: nothing logged there.
  await page.getByText('Month', { exact: true }).click();
  await expect(summary).toContainText('3 of 30 days');
  await page.getByRole('link', { name: 'Previous period' }).click();
  await expect(page).toHaveURL(new RegExp(`/stats\\?period=month&end=${daysAgo(30)}$`));
  await expect(page.getByText('Nothing logged in this period.')).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Today' }).click();
  await expect(summary).toContainText('3 of 30 days');
});
