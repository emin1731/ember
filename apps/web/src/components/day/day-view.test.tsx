import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { DateNavigator } from './date-navigator';
import { DayView } from './day-view';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };
const egg = {
  id: '0193a5c2-0000-7000-8000-0000000000e1',
  entryType: 'FOOD',
  foodId: '0193a5c2-0000-7000-8000-0000000000f1',
  name: 'Egg',
  meal: 'BREAKFAST',
  date: '2026-12-02',
  position: 0,
  quantity: 2,
  unit: 'piece',
  pieceLabel: 'egg',
  baseAmount: 120,
  units: ['g', 'piece'],
  snapshot: {
    baseUnit: 'g',
    per100: { calories: 143, protein: 12.6, carbs: 0.7, fat: 9.5 },
    pieceSize: 60,
    servingSize: null,
  },
  calories: 171.6,
  protein: 15.12,
  carbs: 0.84,
  fat: 11.4,
};
const totals = { calories: 171.6, protein: 15.12, carbs: 0.84, fat: 11.4 };
const day = {
  date: '2026-12-02',
  meals: [
    { meal: 'BREAKFAST', entries: [egg], totals },
    { meal: 'LUNCH', entries: [], totals: zero },
    { meal: 'DINNER', entries: [], totals: zero },
    { meal: 'SNACKS', entries: [], totals: zero },
  ],
  totals,
  goal: null,
};
const me = {
  id: '0193a5c2-0000-7000-8000-000000000001',
  email: 'ann@example.com',
  displayName: 'Ann',
  timezone: 'UTC',
  emailVerified: true,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderWithApi(ui: React.ReactNode) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => Promise.resolve(Response.json(url.includes('/auth/me') ? me : day))),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
}

describe('DayView', () => {
  it('shows the four meals, entries and totals', async () => {
    renderWithApi(<DayView date="2026-12-02" />);
    const breakfast = await screen.findByRole('region', { name: 'Breakfast' });
    expect(within(breakfast).getByText('2 eggs · 120 g')).toBeTruthy();
    expect(within(breakfast).getAllByText('172 kcal')).toHaveLength(2); // subtotal and entry
    for (const meal of ['Lunch', 'Dinner', 'Snacks']) {
      expect(screen.getByRole('region', { name: meal })).toBeTruthy();
    }
    expect(screen.getByTestId('calories-consumed').textContent).toBe('172');
    expect(screen.getByText('No daily goal yet.')).toBeTruthy();
    expect(screen.getByText('15.1 g')).toBeTruthy();
  });
});

describe('DateNavigator', () => {
  it('disables moving past the allowed range', () => {
    render(<DateNavigator date="2000-01-01" timezone="UTC" />);
    expect(screen.getByLabelText('Previous day').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('link', { name: 'Next day' }).getAttribute('href')).toBe(
      '/day/2000-01-02',
    );
    expect(screen.getByRole('link', { name: 'Today' })).toBeTruthy();
    expect((screen.getByLabelText('Go to date') as HTMLInputElement).min).toBe('2000-01-01');
  });
});
