import { expect, test } from './fixtures';
import { createVerifiedUser, logInAs } from './users';

test('the privacy page is public and linked from registration and settings', async ({ page }) => {
  await page.goto('/register');
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
  for (const heading of ['What is stored', 'Who processes it', 'How long it is kept']) {
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  }

  const { email } = await createVerifiedUser(page.request, 'privacy');
  await logInAs(page, email);
  await page.goto('/settings');
  await page.getByRole('main').getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { name: 'Export or delete your data' })).toBeVisible();
});
