import { expect, test } from './fixtures';
import { uniqueEmail } from './mailpit';

/** With EMAIL_VERIFICATION=off (the default for now), registering logs straight into the app. */
test('registering without email verification opens the app at once', async ({ page }) => {
  const probe = await page.request.post('/api/auth/register', {
    headers: { 'X-Requested-With': 'ember' },
    data: {
      email: uniqueEmail('probe'),
      password: 'copper-meadow-lantern',
      displayName: 'P',
      timezone: 'UTC',
    },
  });
  test.skip((await probe.json()).verificationRequired, 'this stack requires email verification');

  await page.goto('/register');
  await page.getByLabel('Name').fill('Ann');
  await page.getByLabel('Email').fill(uniqueEmail('no-verify'));
  await page.getByLabel('Password').fill('copper-meadow-lantern');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/day\/\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByRole('region', { name: 'Set your daily goals' })).toBeVisible();
  await expect(page.getByTestId('calories-consumed')).toHaveText('0');
});
