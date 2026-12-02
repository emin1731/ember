import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { GoalsPage } from './goals-page';

const today = new Date().toISOString().slice(0, 10);
const me = {
  id: '0193a5c2-0000-7000-8000-000000000001',
  email: 'a@b.co',
  displayName: 'Ann',
  timezone: 'UTC',
  emailVerified: true,
};
const current = {
  id: '0193a5c2-0000-7000-8000-0000000000a1',
  effectiveFrom: '2026-01-01',
  calories: 2000,
  protein: 140,
  carbs: 200,
  fat: 70,
};
const older = {
  ...current,
  id: '0193a5c2-0000-7000-8000-0000000000a0',
  effectiveFrom: '2025-06-01',
  calories: 1800,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  const fetchFn = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/auth/me') return Promise.resolve(Response.json(me));
    if (url === '/api/goals/current') return Promise.resolve(Response.json({ goal: current }));
    if (url === '/api/goals' && init?.method === 'PUT') {
      return Promise.resolve(Response.json({ ...JSON.parse(init.body as string), id: 'new' }));
    }
    if (init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }));
    return Promise.resolve(Response.json({ items: [current, older] }));
  });
  vi.stubGlobal('fetch', fetchFn);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <GoalsPage />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return fetchFn;
}

const calls = (fetchFn: ReturnType<typeof setup>, method: string) =>
  fetchFn.mock.calls.filter(([, init]) => init?.method === method);

describe('GoalsPage', () => {
  it('shows the current goals, prefills the form and lists the history', async () => {
    setup();
    const currentCard = await screen.findByRole('region', { name: 'Current goals' });
    expect(within(currentCard).getByText('2,000 kcal')).toBeTruthy();
    expect(within(currentCard).getByText('Since Jan 1, 2026')).toBeTruthy();
    expect((screen.getByLabelText('Calories (kcal per day)') as HTMLInputElement).value).toBe(
      '2000',
    );
    expect((screen.getByLabelText('Effective from') as HTMLInputElement).value).toBe(today);
    expect(screen.getByText('Your macro goals add up to 1,990 kcal (4/4/9).')).toBeTruthy();

    const history = screen.getByRole('region', { name: 'History' });
    expect(within(history).getAllByRole('listitem')).toHaveLength(2);
    expect(within(history).getByText('Current')).toBeTruthy();
  });

  it('saves new goals effective from the chosen date', async () => {
    const fetchFn = setup();
    fireEvent.change(await screen.findByLabelText('Calories (kcal per day)'), {
      target: { value: '2200' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save goals' }));
    await waitFor(() => expect(calls(fetchFn, 'PUT')).toHaveLength(1));
    expect(JSON.parse(calls(fetchFn, 'PUT')[0]![1]!.body as string)).toEqual({
      effectiveFrom: today,
      calories: 2200,
      protein: 140,
      carbs: 200,
      fat: 70,
    });
  });

  it('asks before deleting a record', async () => {
    const fetchFn = setup();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete the goals from Jun 1, 2025' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Delete these goals?' });
    expect(calls(fetchFn, 'DELETE')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(calls(fetchFn, 'DELETE')).toHaveLength(1));
    expect(calls(fetchFn, 'DELETE')[0]![0]).toBe(`/api/goals/${older.id}`);
  });
});
