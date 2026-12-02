import type { DayResponse } from '@ember/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { dayKey } from '@/lib/api/entries';
import { EGG_FOOD, eggEntry, emptyDay, OATMEAL_RECIPE } from '@/test/fixtures';
import { AddFoodDialog } from './add-food-dialog';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  let resolveCreate: (response: Response) => void = () => {};
  const fetchFn = vi.fn((url: string, init?: RequestInit) => {
    if (url.startsWith('/api/foods/recent')) {
      return Promise.resolve(Response.json({ items: [EGG_FOOD, OATMEAL_RECIPE] }));
    }
    if (url === '/api/entries' && init?.method === 'POST') {
      return new Promise<Response>((resolve) => (resolveCreate = resolve));
    }
    return Promise.resolve(Response.json(emptyDay()));
  });
  vi.stubGlobal('fetch', fetchFn);

  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  queryClient.setQueryData(dayKey('2026-12-02'), emptyDay());
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AddFoodDialog date="2026-12-02" meal="BREAKFAST" onClose={onClose} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { fetchFn, queryClient, onClose, resolveCreate: (r: Response) => resolveCreate(r) };
}

const day = (queryClient: QueryClient) =>
  queryClient.getQueryData<DayResponse>(dayKey('2026-12-02'))!;

describe('AddFoodDialog', () => {
  it('logs a recent food: pick it, confirm the quantity, see it at once', async () => {
    const { fetchFn, queryClient, onClose, resolveCreate } = setup();

    fireEvent.click(await screen.findByRole('button', { name: /^Egg/ }));
    expect((screen.getByLabelText('Quantity') as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText('Unit') as HTMLSelectElement).value).toBe('piece');
    expect(screen.getByTestId('nutrition-preview').textContent).toContain('86 kcal');

    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '2' } });
    expect(screen.getByTestId('nutrition-preview').textContent).toContain('172 kcal');
    fireEvent.click(screen.getByRole('button', { name: 'Add to Breakfast' }));

    expect(onClose).toHaveBeenCalled();
    const isPost = ([url, init]: [string, RequestInit?]) =>
      url === '/api/entries' && init?.method === 'POST';
    // The request goes out after onMutate has cancelled the day query.
    await waitFor(() => expect(fetchFn.mock.calls.some(isPost)).toBe(true));
    const post = fetchFn.mock.calls.find(isPost)!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({
      date: '2026-12-02',
      meal: 'BREAKFAST',
      foodId: EGG_FOOD.id,
      quantity: 2,
      unit: 'piece',
    });

    // Optimistic: in the cache before the server answers, with the calculator's totals.
    await waitFor(() => expect(day(queryClient).totals.calories).toBe(171.6));
    expect(day(queryClient).meals[0]!.entries[0]!.id).toMatch(/^temp-/);

    resolveCreate(Response.json(eggEntry(), { status: 201 }));
    await waitFor(() => expect(day(queryClient).meals[0]!.entries[0]!.id).toBe(eggEntry().id));
  });

  it('removes the optimistic entry again when logging fails', async () => {
    const { queryClient, resolveCreate } = setup();
    fireEvent.click(await screen.findByRole('button', { name: /^Egg/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to Breakfast' }));
    await waitFor(() => expect(day(queryClient).totals.calories).toBe(85.8));

    resolveCreate(
      Response.json(
        { type: '/problems/food-archived', title: 'This food is archived', status: 409 },
        { status: 409 },
      ),
    );
    await waitFor(() => expect(day(queryClient).totals.calories).toBe(0));
    expect(await screen.findByText(/Could not log it: This food is archived/)).toBeTruthy();
  });

  it('asks for a valid quantity', async () => {
    const { fetchFn } = setup();
    fireEvent.click(await screen.findByRole('button', { name: /^Egg/ }));
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Breakfast' }));
    expect(screen.getByText('Enter a quantity greater than 0')).toBeTruthy();
    expect(fetchFn.mock.calls.some(([url]) => url === '/api/entries')).toBe(false);
  });

  it('logs a serving of a recipe', async () => {
    const { fetchFn, queryClient } = setup();
    const recipe = await screen.findByRole('button', { name: /^Morning oatmeal/ });
    expect(recipe.textContent).toContain('Recipe');
    expect(recipe.textContent).toContain('275 kcal per serving');
    fireEvent.click(recipe);

    expect((screen.getByLabelText('Quantity') as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText('Unit') as HTMLSelectElement).value).toBe('serving');
    expect(screen.getByTestId('nutrition-preview').textContent).toContain('275 kcal');
    fireEvent.click(screen.getByRole('button', { name: 'Add to Breakfast' }));

    await waitFor(() =>
      expect(
        fetchFn.mock.calls.some(([url, init]) => url === '/api/entries' && init?.method === 'POST'),
      ).toBe(true),
    );
    const post = fetchFn.mock.calls.find(
      ([url, init]) => url === '/api/entries' && init?.method === 'POST',
    )!;
    expect(JSON.parse(post[1]!.body as string)).toMatchObject({
      foodId: OATMEAL_RECIPE.id,
      quantity: 1,
      unit: 'serving',
    });
    const optimistic = day(queryClient).meals[0]!.entries[0]!;
    expect(optimistic).toMatchObject({ entryType: 'RECIPE', calories: 274.5, baseAmount: 210 });
  });
});
