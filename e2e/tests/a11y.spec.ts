import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { createVerifiedUser, logInAs } from './users';

const CSRF = { 'X-Requested-With': 'ember' };
const today = () => new Date().toISOString().slice(0, 10);

/** WCAG 2.2 level A and AA rules (spec §8.4). */
async function expectNoViolations(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const found = violations.map(
    (v) =>
      `${where}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect.soft(found, `accessibility violations on ${where}`).toEqual([]);
}

async function seed(page: Page) {
  const post = async (path: string, data: object) => {
    const res = await page.request.fetch(path, {
      method: path === '/api/goals' ? 'PUT' : 'POST',
      headers: CSRF,
      data,
    });
    expect(res.ok(), `${path} ${res.status()}`).toBe(true);
    return res.json();
  };
  await post('/api/goals', { calories: 2000, protein: 140, carbs: 200, fat: 70 });
  const egg = await post('/api/foods', {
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
  });
  const oats = await post('/api/foods', {
    kind: 'FOOD',
    name: 'Oats',
    baseUnit: 'g',
    calories100: 379,
    protein100: 13.2,
    carbs100: 67.7,
    fat100: 6.5,
  });
  const recipe = await post('/api/foods', {
    kind: 'RECIPE',
    name: 'Porridge',
    servings: 2,
    cookedWeightG: null,
    ingredients: [
      { foodId: oats.id, quantity: 80, unit: 'g' },
      { foodId: egg.id, quantity: 1, unit: 'piece' },
    ],
  });
  await post('/api/entries', {
    date: today(),
    meal: 'BREAKFAST',
    foodId: egg.id,
    quantity: 2,
    unit: 'piece',
  });
  await post('/api/entries/quick', {
    date: today(),
    meal: 'DINNER',
    name: 'Pizza',
    calories: 2500,
  });
  return { egg, recipe };
}

test('public pages have no accessibility violations', async ({ page }) => {
  for (const path of ['/login', '/register', '/forgot-password', '/privacy']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoViolations(page, path);
  }
});

test('app pages and dialogs have no accessibility violations', async ({ page }) => {
  const { email } = await createVerifiedUser(page.request, 'a11y');
  await logInAs(page, email);
  const { egg, recipe } = await seed(page);

  await page.goto(`/day/${today()}`);
  await expect(page.getByTestId('calories-consumed')).toHaveText('2,672');
  await expectNoViolations(page, 'day');

  await page.getByRole('button', { name: 'Add to Breakfast' }).click();
  await expect(page.getByRole('dialog', { name: 'Add to Breakfast' })).toBeVisible();
  await expectNoViolations(page, 'add food dialog');
  await page.getByRole('dialog').getByRole('button', { name: /^Egg/ }).click();
  await expectNoViolations(page, 'quantity step');
  await page.keyboard.press('Escape');

  await page
    .getByRole('region', { name: 'Breakfast' })
    .getByRole('button', { name: /^Egg/ })
    .click();
  await expect(page.getByRole('dialog', { name: 'Egg' })).toBeVisible();
  await expectNoViolations(page, 'entry editor');
  await page.keyboard.press('Escape');

  const pages: [string, string][] = [
    ['/foods', 'Foods'],
    ['/foods/new', 'New food'],
    [`/foods/${egg.id}`, 'Egg'],
    ['/recipes/new', 'New recipe'],
    [`/recipes/${recipe.id}`, 'Porridge'],
    ['/goals', 'Goals'],
    ['/settings', 'Settings'],
    ['/stats', 'Statistics'],
    ['/stats?period=3m', 'Statistics'],
  ];
  for (const [path, heading] of pages) {
    await page.goto(path);
    await expect(
      page
        .getByRole('heading', { name: heading, level: 1 })
        .or(page.getByRole('main').getByText(heading).first()),
    ).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expectNoViolations(page, path);
  }

  await page.getByText('Show as a table').click();
  await expectNoViolations(page, 'stats table');

  await page.goto('/foods/import');
  await page.getByLabel('Or paste JSON').fill(
    JSON.stringify({
      version: 1,
      foods: [
        { name: 'Skyr', per: '100g', calories: 63, protein: 11, carbs: 4, fat: 0.2 },
        { name: 'Egg', per: '100g', calories: 150, protein: 13, carbs: 1, fat: 10 },
        { name: 'Tea', per: 'cup', calories: 1, protein: 0, carbs: 0, fat: 0 },
      ],
    }),
  );
  await expectNoViolations(page, 'import');
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByText('Item 3: Tea')).toBeVisible();
  await expectNoViolations(page, 'import preview');
});

/** Visible controls smaller than 44 × 44 px (spec §8.4). Links inside running text are exempt. */
function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const selector =
      'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=link], [role=button]';
    return [...document.querySelectorAll<HTMLElement>(selector)].flatMap((el) => {
      // A radio button or checkbox is activated by its whole label, so the label is the target.
      const isToggle =
        el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox');
      const box = ((isToggle && el.closest('label')) || el).getBoundingClientRect();
      const style = getComputedStyle(el);
      const hidden = box.width <= 1 || box.height <= 1 || style.visibility === 'hidden';
      if (hidden || style.display === 'inline') return [];
      if (box.width >= 44 && box.height >= 44) return [];
      const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40);
      return [
        `${el.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}×${Math.round(box.height)}`,
      ];
    });
  });
}

test('touch targets are at least 44 × 44 px', async ({ page }) => {
  const { email } = await createVerifiedUser(page.request, 'targets');
  await page.goto('/login');
  expect.soft(await smallTargets(page), '/login').toEqual([]);
  await logInAs(page, email);
  await seed(page);
  for (const path of [
    `/day/${today()}`,
    '/foods',
    '/foods/new',
    '/recipes/new',
    '/goals',
    '/settings',
    '/stats',
    '/foods/import',
  ]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect.soft(await smallTargets(page), path).toEqual([]);
  }
  await page.goto(`/day/${today()}`);
  await page.getByRole('button', { name: 'Add to Breakfast' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Egg/ }).click();
  expect.soft(await smallTargets(page), 'add food dialog').toEqual([]);
});

test('log a food with the keyboard only, with a visible focus ring', async ({ page }) => {
  const { email } = await createVerifiedUser(page.request, 'keyboard');
  await logInAs(page, email);
  await seed(page);
  await page.goto(`/day/${today()}`);
  await expect(page.getByTestId('calories-consumed')).toHaveText('2,672');

  /** Tabs forward until the focused element has the given accessible name. */
  async function tabTo(name: RegExp) {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return null;
        const style = getComputedStyle(el);
        // The accessible name leaves out decorative (aria-hidden) parts such as letter tiles.
        const visible = el.cloneNode(true) as HTMLElement;
        visible.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove());
        return {
          name: (el.getAttribute('aria-label') ?? visible.textContent ?? '').trim(),
          ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
        };
      });
      if (focused && name.test(focused.name)) {
        expect(focused.ring, `focus ring on "${focused.name}"`).toBe(true);
        return;
      }
    }
    throw new Error(`Could not reach ${name} with Tab`);
  }

  await tabTo(/^Add to Lunch$/);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Add to Lunch' });
  await expect(dialog.getByLabel('Search foods')).toBeFocused();
  await page.keyboard.type('egg');
  await tabTo(/^Egg/);
  await page.keyboard.press('Enter');
  await expect(dialog.getByLabel('Quantity')).toHaveValue('1');
  await dialog.getByLabel('Quantity').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('3');
  await tabTo(/^Add to Lunch$/);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('region', { name: 'Lunch' })).toContainText('3 eggs');
  await expect(page.getByTestId('calories-consumed')).toHaveText('2,929');

  // Escape closes a dialog and focus goes back to what opened it.
  await tabTo(/^Add to Snacks$/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add to Snacks' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Add to Snacks' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add to Snacks' })).toBeFocused();
});
