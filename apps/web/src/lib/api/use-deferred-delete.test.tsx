import type { DayResponse } from '@ember/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { withEntry } from '@/lib/day';
import { eggEntry, emptyDay } from '@/test/fixtures';
import { dayKey } from './entries';
import { hidePendingDeletes, UNDO_WINDOW_MS, useDeferredDelete } from './use-deferred-delete';

const KEY = dayKey('2026-12-02');
let queryClient: QueryClient;
let fetchFn: ReturnType<typeof vi.fn>;

function DeleteButton() {
  const remove = useDeferredDelete();
  return <button onClick={() => remove(eggEntry())}>Delete egg</button>;
}

function setup(
  response: () => Promise<Response> = () => Promise.resolve(new Response(null, { status: 204 })),
) {
  fetchFn = vi.fn(response);
  vi.stubGlobal('fetch', fetchFn);
  queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  queryClient.setQueryData(KEY, withEntry(emptyDay(), eggEntry()));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
  render(<DeleteButton />, { wrapper });
}

const day = () => queryClient.getQueryData<DayResponse>(KEY)!;
const deletes = () => fetchFn.mock.calls.filter(([, init]) => init?.method === 'DELETE');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useDeferredDelete', () => {
  it('removes the entry at once; Undo brings it back without any request', async () => {
    setup();
    fireEvent.click(screen.getByText('Delete egg'));
    expect(day().totals.calories).toBe(0);
    expect(screen.getByText('Deleted Egg')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS * 2));

    expect(day().totals.calories).toBe(171.6);
    expect(deletes()).toHaveLength(0);
  });

  it('sends exactly one DELETE when the undo window ends', async () => {
    setup();
    fireEvent.click(screen.getByText('Delete egg'));
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS - 1));
    expect(deletes()).toHaveLength(0);
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(deletes()).toHaveLength(1);
    expect(deletes()[0]![0]).toBe(`/api/entries/${eggEntry().id}`);
    expect(deletes()[0]![1].keepalive).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));
    expect(deletes()).toHaveLength(1);
  });

  it('sends pending deletes immediately (keepalive) when the page is hidden, and only once', async () => {
    setup();
    fireEvent.click(screen.getByText('Delete egg'));
    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(deletes()).toHaveLength(1);
    expect(deletes()[0]![1].keepalive).toBe(true);
    expect(screen.queryByText('Deleted Egg')).toBeNull();

    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS * 2));
    expect(deletes()).toHaveLength(1);
  });

  it('puts the entry back and explains when the delete fails', async () => {
    setup(() =>
      Promise.resolve(
        Response.json({ type: '/problems/internal', title: 'Boom', status: 500 }, { status: 500 }),
      ),
    );
    fireEvent.click(screen.getByText('Delete egg'));
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));
    expect(day().totals.calories).toBe(171.6);
    expect(screen.getByText(/Could not delete Egg/)).toBeTruthy();
  });

  it('keeps a pending entry hidden if the day is refetched during the undo window', async () => {
    setup();
    fireEvent.click(screen.getByText('Delete egg'));
    const refetched = withEntry(emptyDay(), eggEntry());
    expect(hidePendingDeletes(refetched).totals.calories).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(hidePendingDeletes(refetched).totals.calories).toBe(171.6);
  });
});
