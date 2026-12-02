import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { emptyFoodForm } from '@/lib/food-form';
import { FoodForm } from './food-form';

afterEach(cleanup);

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function renderForm(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  render(
    <FoodForm
      defaultValues={emptyFoodForm()}
      submitLabel="Create food"
      saving={false}
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
}

function fillEgg() {
  type('Name', 'Egg');
  type('Protein (g)', '12,6');
  type('Carbs (g)', '0.7');
  type('Fat (g)', '9.5');
}

describe('FoodForm', () => {
  it('shows calories from macros and submits the normalized food', async () => {
    const onSubmit = renderForm();
    fillEgg();
    expect(screen.getByText('From macros: 139 kcal. Leave empty to use it.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Create food' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      name: 'Egg',
      calories100: 138.7,
      protein100: 12.6,
      defaultUnit: 'g',
    });
  });

  it('warns when the calories differ from the macros by more than 15%', () => {
    renderForm();
    fillEgg();
    type('Calories (kcal)', '200');
    expect(screen.getByText(/differ from the macros \(139 kcal\) by more than 15%/)).toBeTruthy();
  });

  it('shows the combined-macro rule under the macros', async () => {
    const onSubmit = renderForm();
    type('Name', 'Odd');
    type('Protein (g)', '60');
    type('Carbs (g)', '30');
    type('Fat (g)', '20');
    fireEvent.click(screen.getByRole('button', { name: 'Create food' }));
    expect(
      await screen.findByText('Protein, carbs and fat add up to more than 100 g per 100 g'),
    ).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('puts a duplicate-name error from the API on the name field', async () => {
    renderForm(
      vi.fn().mockRejectedValue(
        new ApiError({
          type: '/problems/duplicate-name',
          title: 'You already have a food or recipe with this name',
          status: 409,
          errors: [{ field: 'name', message: 'You already have a food or recipe with this name' }],
        }),
      ),
    );
    fillEgg();
    fireEvent.click(screen.getByRole('button', { name: 'Create food' }));
    const input = screen.getByLabelText('Name');
    await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByText('You already have a food or recipe with this name')).toBeTruthy();
  });

  it('lists the recipes when a change would break them', async () => {
    renderForm(
      vi.fn().mockRejectedValue(
        new ApiError({
          type: '/problems/food-in-use',
          title: 'This food is used in recipes',
          status: 409,
          detail: 'Recipes use this food, so its unit cannot change.',
          recipes: [{ id: '1', name: 'Omelette' }],
        }),
      ),
    );
    fillEgg();
    fireEvent.click(screen.getByRole('button', { name: 'Create food' }));
    expect(
      await screen.findByText('Recipes use this food, so its unit cannot change.'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Omelette' }).getAttribute('href')).toBe('/recipes/1');
  });

  it('only offers pieces as default unit once a piece size is entered', () => {
    renderForm();
    const pieces = screen.getByRole('option', { name: 'Pieces' }) as HTMLOptionElement;
    expect(pieces.disabled).toBe(true);
    type('Size (g)', '60');
    expect(pieces.disabled).toBe(false);
  });
});
