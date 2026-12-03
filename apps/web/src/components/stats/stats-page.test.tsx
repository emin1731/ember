import { addDays, dateRange, type StatsResponse } from '@ember/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type * as Recharts from 'recharts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatsPage } from './stats-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
// jsdom has no layout: give the chart a fixed size instead of measuring its container.
vi.mock('recharts', async (importOriginal) => {
  const recharts = await importOriginal<typeof Recharts>();
  return {
    ...recharts,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 600, height: 240 }}>{children}</div>
    ),
  };
});

const today = new Date().toISOString().slice(0, 10);
const me = {
  id: '0193a5c2-0000-7000-8000-000000000001',
  email: 'a@b.co',
  displayName: 'Ann',
  timezone: 'UTC',
  emailVerified: true,
};

function response(from: string, to: string, logged: boolean): StatsResponse {
  return {
    from,
    to,
    days: dateRange(from, to).map((date, i) => ({
      date,
      calories: logged && i < 2 ? 2000 + i * 500 : 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      goalCalories: 2000,
      logged: logged && i < 2,
    })),
    averages: logged ? { calories: 2250, protein: 120.5, carbs: 200, fat: 70 } : null,
    averageGoal: logged ? { calories: 2000, protein: 150, carbs: 220, fat: 70 } : null,
    daysLogged: logged ? 2 : 0,
    daysWithGoal: logged ? 2 : 0,
    daysWithinGoal: logged ? 1 : 0,
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

function setup(props: { period?: string; end?: string }, logged = true) {
  const fetchFn = vi.fn((url: string) => {
    if (url === '/api/auth/me') return Promise.resolve(Response.json(me));
    const params = new URL(url, 'http://x').searchParams;
    return Promise.resolve(Response.json(response(params.get('from')!, params.get('to')!, logged)));
  });
  vi.stubGlobal('fetch', fetchFn);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StatsPage {...props} />
    </QueryClientProvider>,
  );
  return fetchFn;
}

describe('StatsPage', () => {
  it('loads the week ending today and shows the summary', async () => {
    const fetchFn = setup({});
    expect(await screen.findByText('2,250 kcal')).toBeTruthy();
    expect(fetchFn).toHaveBeenCalledWith(
      `/api/stats?from=${addDays(today, -6)}&to=${today}`,
      expect.anything(),
    );
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(within(summary).getByText('2 of 7 days')).toBeTruthy();
    expect(within(summary).getByText('1 of 2 days')).toBeTruthy();
    expect(within(summary).getByText('120.5 g')).toBeTruthy();
    expect(within(summary).getByText('Goal 2,000 kcal')).toBeTruthy();
    expect((screen.getByLabelText('Week') as HTMLInputElement).checked).toBe(true);
    // Today is the end: no next period and no Today button.
    expect(screen.getByLabelText('Next period').getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByRole('link', { name: 'Today' })).toBeNull();
  });

  it('lists the bars as a table with links and an over-goal label', async () => {
    setup({});
    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(8);
    const second = rows[2]!;
    expect(within(second).getByRole('link').getAttribute('href')).toBe(
      `/day/${addDays(today, -5)}`,
    );
    expect(within(second).getByText('Over goal')).toBeTruthy();
    expect(within(rows[3]!).getByText('Not logged')).toBeTruthy();
  });

  it('uses the period and end date from the URL, with arrows by one period', async () => {
    const end = addDays(today, -40);
    const fetchFn = setup({ period: 'month', end });
    await screen.findByText('2,250 kcal');
    expect(fetchFn).toHaveBeenCalledWith(
      `/api/stats?from=${addDays(end, -29)}&to=${end}`,
      expect.anything(),
    );
    expect(screen.getByLabelText('Previous period').getAttribute('href')).toBe(
      `/stats?period=month&end=${addDays(end, -30)}`,
    );
    expect(screen.getByLabelText('Next period').getAttribute('href')).toBe(
      `/stats?period=month&end=${addDays(end, 30)}`,
    );
    expect(screen.getByRole('link', { name: 'Today' }).getAttribute('href')).toBe(
      `/stats?period=month&end=${today}`,
    );

    fireEvent.click(screen.getByLabelText('3 Months'));
    expect(push).toHaveBeenCalledWith(`/stats?period=3m&end=${end}`);
  });

  it('shows 13 weekly rows for 3 months', async () => {
    setup({ period: '3m' });
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(14);
    expect(within(table).getAllByRole('link')[12]!.getAttribute('href')).toBe(
      `/stats?period=week&end=${today}`,
    );
  });

  it('says when nothing is logged', async () => {
    setup({}, false);
    expect(await screen.findByText('Nothing logged in this period.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
