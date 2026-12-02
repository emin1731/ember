import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { eggEntry } from '@/test/fixtures';
import { EntryEditor } from './entry-editor';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderEditor(entry = eggEntry()) {
  const fetchFn = vi.fn(() => Promise.resolve(Response.json({ ...entry, quantity: 3 })));
  vi.stubGlobal('fetch', fetchFn);
  const onClose = vi.fn();
  const onDelete = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <EntryEditor entry={entry} timezone="UTC" onClose={onClose} onDelete={onDelete} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { fetchFn, onClose, onDelete };
}

describe('EntryEditor', () => {
  it('previews from the snapshot and saves only what changed', async () => {
    const { fetchFn, onClose } = renderEditor();
    expect(screen.getByTestId('nutrition-preview').textContent).toContain('172 kcal');
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '3' } });
    expect(screen.getByTestId('nutrition-preview').textContent).toContain('257 kcal');
    fireEvent.change(screen.getByLabelText('Meal'), { target: { value: 'LUNCH' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(onClose).toHaveBeenCalled();
    await waitFor(() => expect(fetchFn).toHaveBeenCalled());
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/entries/${eggEntry().id}`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({ quantity: 3, meal: 'LUNCH' });
  });

  it('edits quick entries with the quick-add form', () => {
    renderEditor(
      eggEntry({ entryType: 'QUICK', snapshot: null, quantity: null, unit: null, name: 'Cake' }),
    );
    expect((screen.getByLabelText('Label') as HTMLInputElement).value).toBe('Cake');
    expect(screen.queryByLabelText('Quantity')).toBeNull();
  });

  it('hands the entry to the deferred delete', () => {
    const { onDelete, fetchFn } = renderEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }));
    expect(onDelete).toHaveBeenCalledWith(eggEntry());
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
