import { LIMITS, type ImportPreviewResponse } from '@ember/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImportPage } from './import-page';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const food = (name: string, overrides: object = {}) => ({
  name,
  note: null,
  baseUnit: 'g' as const,
  calories100: 143,
  protein100: 12.6,
  carbs100: 0.7,
  fat100: 9.5,
  pieceSize: null,
  pieceLabel: null,
  defaultUnit: 'g' as const,
  ...overrides,
});

const PREVIEW: ImportPreviewResponse = {
  new: [{ index: 0, food: food('Skyr', { calories100: 63 }) }],
  duplicates: [
    {
      index: 1,
      existing: { id: '0193a5c2-0000-7000-8000-0000000000f1', ...food('Egg') },
      imported: food('Egg', { calories100: 150 }),
      warning: null,
    },
    {
      index: 2,
      existing: { id: '0193a5c2-0000-7000-8000-0000000000f2', ...food('Milk') },
      imported: food('Milk', { baseUnit: 'ml', defaultUnit: 'ml' }),
      warning: {
        message: 'Recipes use this food, so its unit cannot change.',
        recipes: [{ id: '0193a5c2-0000-7000-8000-0000000000c1', name: 'Morning oatmeal' }],
      },
    },
  ],
  invalid: [
    { index: 3, name: 'Cup', reasons: [{ field: 'per', message: 'Use "100g" or "100ml"' }] },
  ],
  limit: { active: 3, max: 5000, adding: 1, exceeded: false },
};

const TEXT = '{"version":1,"foods":[]}';

function setup(previewResponse: Response = Response.json(PREVIEW)) {
  const fetchFn = vi.fn((url: string, _init?: RequestInit) => {
    if (url === '/api/foods/import/preview') return Promise.resolve(previewResponse);
    return Promise.resolve(Response.json({ created: 1, updated: 1, skipped: 0, invalid: 2 }));
  });
  vi.stubGlobal('fetch', fetchFn);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportPage />
    </QueryClientProvider>,
  );
  return fetchFn;
}

const paste = (text: string) =>
  fireEvent.change(screen.getByLabelText('Or paste JSON'), { target: { value: text } });

describe('ImportPage', () => {
  it('previews pasted JSON, then imports it with the chosen strategy', async () => {
    const fetchFn = setup();
    paste(TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));

    expect(await screen.findByText(/^New/)).toBeTruthy();
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/foods/import/preview');
    expect(init).toMatchObject({ method: 'POST', body: TEXT });
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');

    // Groups with counts, the comparison and the reasons.
    expect([...document.querySelectorAll('summary')].map((s) => s.textContent)).toEqual([
      'New (1)',
      'Already in your library (2)',
      'Invalid (1)',
    ]);
    expect(
      screen.getByText('63 kcal · 12.6 g protein · 0.7 g carbs · 9.5 g fat per 100 g'),
    ).toBeTruthy();
    const egg = screen.getByText('Item 2: Egg').closest('li')!;
    const calories = within(egg).getByRole('row', { name: /Calories/ });
    expect(calories.textContent).toContain('143 kcal');
    expect(calories.textContent).toContain('150 kcal (changed)');
    expect(screen.getByText(/Won’t be updated: Recipes use this food/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Morning oatmeal' }).getAttribute('href')).toBe(
      '/recipes/0193a5c2-0000-7000-8000-0000000000c1',
    );
    expect(screen.getByText('Item 4: Cup')).toBeTruthy();
    expect(screen.getByText(': Use "100g" or "100ml"', { exact: false })).toBeTruthy();

    // Skip imports only the new food; Update adds the duplicate that won't break a recipe.
    expect(screen.getByRole('button', { name: 'Import 1 food' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Update existing'));
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 foods' }));

    const result = await screen.findByRole('region', { name: 'Import result' });
    expect(within(result).getByText('Created').nextSibling?.textContent).toBe('1');
    expect(within(result).getByText('Invalid').nextSibling?.textContent).toBe('2');
    const [commitUrl, commitInit] = fetchFn.mock.calls[1] as [string, RequestInit];
    expect(commitUrl).toBe('/api/foods/import?duplicateStrategy=UPDATE');
    expect(commitInit.body).toBe(TEXT);
  });

  it('reads a chosen file and rejects files over 1 MB without a request', async () => {
    const fetchFn = setup();
    const input = screen.getByLabelText('JSON file');
    const big = new File(['x'.repeat(LIMITS.import.maxBytes + 1)], 'big.json');
    fireEvent.change(input, { target: { files: [big] } });
    expect(await screen.findByText(/larger than 1 MB/)).toBeTruthy();

    fireEvent.change(input, { target: { files: [new File([TEXT], 'foods.json')] } });
    await waitFor(() =>
      expect(screen.getByLabelText('Or paste JSON').getAttribute('placeholder')).toBe(
        'Using foods.json',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByText(/^New/);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect((fetchFn.mock.calls[0] as [string, RequestInit])[1].body).toBe(TEXT);
  });

  it('shows why the API rejected the file', async () => {
    setup(
      Response.json(
        {
          type: '/problems/validation',
          title: 'Invalid request',
          status: 400,
          errors: [{ field: 'body', message: 'Malformed JSON' }],
        },
        { status: 400 },
      ),
    );
    paste('{"version": 1, "foods": [');
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Malformed JSON')).toBeTruthy();
  });

  it('asks for input first, and blocks an import over the limit', async () => {
    const fetchFn = setup(
      Response.json({ ...PREVIEW, limit: { active: 5000, max: 5000, adding: 1, exceeded: true } }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByText('Choose a file or paste JSON first.')).toBeTruthy();
    expect(fetchFn).not.toHaveBeenCalled();

    paste(TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText(/You can have up to 5,000 active foods/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Import 1 food' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
