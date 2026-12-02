import type { FoodResponse } from '@ember/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { emptyRecipeForm } from '@/lib/recipe-form';
import { EGG_FOOD } from '@/test/fixtures';
import { RecipeForm } from './recipe-form';

const food = (overrides: Partial<FoodResponse>): FoodResponse => ({
  ...EGG_FOOD,
  pieceSize: null,
  pieceLabel: null,
  defaultUnit: 'g',
  ...overrides,
});
const OATS = food({
  id: '0193a5c2-0000-7000-8000-0000000000f2',
  name: 'Oats',
  calories100: 379,
  protein100: 13.2,
  carbs100: 67.7,
  fat100: 6.5,
});
const MILK = food({
  id: '0193a5c2-0000-7000-8000-0000000000f3',
  name: 'Milk',
  baseUnit: 'ml',
  defaultUnit: 'ml',
  calories100: 64,
  protein100: 3.4,
  carbs100: 4.8,
  fat100: 3.6,
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderForm(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const q = new URL(url, 'http://x').searchParams.get('q') ?? '';
      const items = [OATS, MILK, EGG_FOOD].filter((f) =>
        f.name.toLowerCase().includes(q.toLowerCase()),
      );
      return Promise.resolve(Response.json({ items, page: 1, size: 8, total: items.length }));
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RecipeForm
        initial={emptyRecipeForm()}
        submitLabel="Create recipe"
        saving={false}
        onSubmit={onSubmit}
      />
    </QueryClientProvider>,
  );
  return onSubmit;
}

async function add(name: string) {
  fireEvent.change(screen.getByLabelText('Add ingredient'), { target: { value: name } });
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));
}

async function buildOatmeal() {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Morning oatmeal' } });
  await add('Oats');
  fireEvent.change(screen.getByLabelText('Quantity of Oats'), { target: { value: '80' } });
  await add('Milk');
  fireEvent.change(screen.getByLabelText('Quantity of Milk'), { target: { value: '250' } });
  await add('Egg');
  fireEvent.change(screen.getByLabelText('Servings'), { target: { value: '2' } });
}

describe('RecipeForm', () => {
  it('builds a recipe with live totals and per-line units', async () => {
    renderForm();
    await buildOatmeal();

    expect((screen.getByLabelText('Quantity of Egg') as HTMLInputElement).value).toBe('1');
    const eggUnits = within(screen.getByLabelText('Unit of Egg'))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(eggUnits).toEqual(['g', 'eggs (60 g each)']);
    expect(within(screen.getByLabelText('Unit of Milk')).getAllByRole('option')).toHaveLength(1);

    // Automatic weight: 80 + 250 + 60 = 390 g.
    expect(screen.getByText('Automatic (sum of ingredients: 390 g)')).toBeTruthy();
    const totals = screen.getByTestId('recipe-totals');
    expect(totals.textContent).toContain('Per serving (195 g)');
    expect(totals.textContent).toContain('275 kcal');

    fireEvent.click(screen.getByLabelText('Weighed after cooking'));
    fireEvent.change(screen.getByLabelText('Cooked weight (g)'), { target: { value: '420' } });
    expect(totals.textContent).toContain('Per 100 g131 kcal');
    expect(totals.textContent).toContain('Per serving (210 g)275 kcal');
    expect(totals.textContent).toContain('Total (420 g)549 kcal');
  });

  it('submits the request', async () => {
    const onSubmit = renderForm();
    await buildOatmeal();
    fireEvent.click(screen.getByRole('button', { name: 'Create recipe' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0]).toEqual({
      kind: 'RECIPE',
      name: 'Morning oatmeal',
      note: null,
      cookedWeightG: null,
      servings: 2,
      defaultUnit: 'serving',
      ingredients: [
        { foodId: OATS.id, quantity: 80, unit: 'g' },
        { foodId: MILK.id, quantity: 250, unit: 'ml' },
        { foodId: EGG_FOOD.id, quantity: 1, unit: 'piece' },
      ],
    });
  });

  it('checks the form before sending, and removes lines', async () => {
    const onSubmit = renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Create recipe' }));
    expect(await screen.findByText('Add at least one ingredient')).toBeTruthy();
    expect(screen.getByText('Enter a name')).toBeTruthy();
    await add('Oats');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Oats' }));
    expect(screen.queryByLabelText('Quantity of Oats')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows API errors on the name and on the right ingredient', async () => {
    renderForm(
      vi.fn().mockRejectedValue(
        new ApiError({
          type: '/problems/validation',
          title: 'Invalid request',
          status: 400,
          errors: [
            { field: 'name', message: 'You already have a food or recipe with this name' },
            { field: 'ingredients.1.foodId', message: 'Milk is archived' },
          ],
        }),
      ),
    );
    await buildOatmeal();
    fireEvent.click(screen.getByRole('button', { name: 'Create recipe' }));
    expect(
      await screen.findByText('You already have a food or recipe with this name'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Unit of Milk').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Milk is archived')).toBeTruthy();
  });
});
