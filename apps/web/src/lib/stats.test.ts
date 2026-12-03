import { dateRange, type StatsResponse } from '@ember/shared';
import { describe, expect, it } from 'vitest';
import {
  chartPoints,
  daysText,
  niceTicks,
  parseEnd,
  parsePeriod,
  periodRange,
  rangeLabel,
  shiftEnd,
} from './stats';

const TODAY = '2026-12-03';

function stats(
  from: string,
  to: string,
  days: Record<string, { calories?: number; goal?: number | null; logged?: boolean }> = {},
): StatsResponse {
  return {
    from,
    to,
    days: dateRange(from, to).map((date) => {
      const day = days[date];
      return {
        date,
        calories: day?.calories ?? 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        goalCalories: day?.goal ?? null,
        logged: day?.logged ?? day?.calories !== undefined,
      };
    }),
    averages: null,
    averageGoal: null,
    daysLogged: 0,
    daysWithGoal: 0,
    daysWithinGoal: 0,
  };
}

describe('periods', () => {
  it('parses the period and end date from the URL', () => {
    expect(parsePeriod('month')).toBe('month');
    expect(parsePeriod('3m')).toBe('3m');
    expect(parsePeriod('year')).toBe('week');
    expect(parsePeriod(undefined)).toBe('week');
    expect(parseEnd(undefined, 'week', TODAY)).toBe(TODAY);
    expect(parseEnd('2026-11-15', 'week', TODAY)).toBe('2026-11-15');
    expect(parseEnd('2027-01-01', 'week', TODAY)).toBe(TODAY);
    expect(parseEnd('nope', 'week', TODAY)).toBe(TODAY);
    expect(parseEnd('2000-01-02', 'week', TODAY)).toBe('2000-01-07');
  });

  it('covers 7, 30 and 91 days ending on the end date', () => {
    expect(periodRange('week', TODAY)).toEqual({ from: '2026-11-27', to: TODAY });
    expect(periodRange('month', TODAY)).toEqual({ from: '2026-11-04', to: TODAY });
    expect(periodRange('3m', TODAY)).toEqual({ from: '2026-09-04', to: TODAY });
  });

  it('moves by one period, never past today or before 2000', () => {
    expect(shiftEnd(TODAY, 'week', -1, TODAY)).toBe('2026-11-26');
    expect(shiftEnd(TODAY, 'week', 1, TODAY)).toBeNull();
    expect(shiftEnd('2026-11-26', 'week', 1, TODAY)).toBe(TODAY);
    expect(shiftEnd('2026-11-30', 'week', 1, TODAY)).toBe(TODAY);
    expect(shiftEnd('2026-11-01', 'month', 1, TODAY)).toBe('2026-12-01');
    expect(shiftEnd('2026-11-10', 'month', 1, TODAY)).toBe(TODAY);
    expect(shiftEnd('2000-01-13', 'week', -1, TODAY)).toBe('2000-01-07'); // Jan 1–7
    expect(shiftEnd('2000-01-10', 'week', -1, TODAY)).toBe('2000-01-07');
    expect(shiftEnd('2000-01-07', 'week', -1, TODAY)).toBeNull();
  });

  it('labels ranges and day counts', () => {
    expect(rangeLabel('2026-11-27', TODAY)).toBe('Nov 27 – Dec 3, 2026');
    expect(rangeLabel('2025-12-29', '2026-01-04')).toBe('Dec 29, 2025 – Jan 4, 2026');
    expect(daysText(18, 21)).toBe('18 of 21 days');
    expect(daysText(1, 1)).toBe('1 of 1 day');
  });
});

describe('niceTicks', () => {
  it('gives round steps from 0 that cover the highest value', () => {
    expect(niceTicks(2500)).toEqual([0, 1000, 2000, 3000]);
    expect(niceTicks(2000)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(niceTicks(1800)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(niceTicks(90)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(0)).toEqual([0, 500, 1000]);
  });
});

describe('chartPoints', () => {
  it('has one bar per day, no bar for days not logged, and flags days over goal', () => {
    const points = chartPoints(
      stats('2026-11-27', TODAY, {
        '2026-11-27': { calories: 2200, goal: 2000 },
        '2026-11-28': { calories: 2200.5, goal: 2000 },
        '2026-11-29': { goal: 2000 },
        '2026-11-30': { calories: 0, logged: true },
      }),
      'week',
    );
    expect(points).toHaveLength(7);
    expect(points[0]).toEqual({
      key: '2026-11-27',
      from: '2026-11-27',
      to: '2026-11-27',
      calories: 2200,
      goal: 2000,
      over: false,
      href: '/day/2026-11-27',
    });
    expect(points[1]!.over).toBe(true);
    expect(points[2]).toMatchObject({ calories: null, goal: 2000, over: false });
    expect(points[3]).toMatchObject({ calories: 0, goal: null });
  });

  it('groups 3 months into 13 weeks ending on the end date', () => {
    const range = periodRange('3m', TODAY);
    const points = chartPoints(
      stats(range.from, range.to, {
        // Last week: two logged days, a goal on three days.
        '2026-11-27': { goal: 1800 },
        '2026-11-28': { calories: 2000, goal: 2000 },
        '2026-12-03': { calories: 2501, goal: 2000 },
      }),
      '3m',
    );
    expect(points).toHaveLength(13);
    expect(points[0]).toMatchObject({ from: '2026-09-04', to: '2026-09-10', calories: null });
    expect(points[12]).toEqual({
      key: TODAY,
      from: '2026-11-27',
      to: TODAY,
      // Averages over the logged days, and over the days with a goal.
      calories: 2250.5,
      goal: 1933.3,
      over: true,
      href: '/stats?period=week&end=2026-12-03',
    });
  });
});
