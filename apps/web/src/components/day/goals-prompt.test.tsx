import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DailySummary, MacroProgress } from './daily-summary';
import { GoalsPrompt } from './goals-prompt';

const goal = { effectiveFrom: '2026-12-01', calories: 2000, protein: 140, carbs: 200, fat: 70 };

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderPrompt(items: unknown[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(Response.json({ items }))),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GoalsPrompt />
    </QueryClientProvider>,
  );
}

describe('GoalsPrompt', () => {
  it('asks users without any goals to set them', async () => {
    renderPrompt([]);
    expect(await screen.findByRole('region', { name: 'Set your daily goals' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Set goals' }).getAttribute('href')).toBe('/goals');
  });

  it('stays away once there are goals', async () => {
    renderPrompt([{ ...goal, id: 'g' }]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('region', { name: 'Set your daily goals' })).toBeNull();
  });

  it('"Not now" hides it on this device', async () => {
    renderPrompt([]);
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('region', { name: 'Set your daily goals' })).toBeNull();
    cleanup();
    renderPrompt([]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('region', { name: 'Set your daily goals' })).toBeNull();
  });
});

describe('DailySummary with a goal', () => {
  it('shows what is left', () => {
    render(
      <DailySummary totals={{ calories: 1234.5, protein: 0, carbs: 0, fat: 0 }} goal={goal} />,
    );
    expect(screen.getByText('kcal eaten of 2,000')).toBeTruthy();
    expect(screen.getByText('766')).toBeTruthy(); // 2000 − 1234.5 = 765.5, shown rounded
    expect(screen.getByText('kcal left')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Calories' })).toBeTruthy();
  });

  it('says "over" in words, not only in red', () => {
    render(<DailySummary totals={{ calories: 2500, protein: 0, carbs: 0, fat: 0 }} goal={goal} />);
    expect(screen.getByText('500')).toBeTruthy();
    expect(screen.getByText('kcal over').className).toContain('text-danger');
  });

  it('shows macro progress against the goal', () => {
    render(
      <MacroProgress totals={{ calories: 0, protein: 150.04, carbs: 100, fat: 20 }} goal={goal} />,
    );
    expect(screen.getByText('150.0 g / 140 g (over)')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Carbs' }).getAttribute('aria-valuemax')).toBe(
      '200',
    );
  });
});
