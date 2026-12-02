import { describe, expect, it } from 'vitest';
import {
  addDays,
  dateRange,
  diffDays,
  isDateInBounds,
  isIsoDate,
  isValidTimeZone,
  maxDate,
  todayInTimeZone,
  weekBuckets,
} from './dates.js';

describe('todayInTimeZone', () => {
  // 2026-12-02 10:30 UTC = 23:30 the same day in Auckland (NZDT, UTC+13).
  const lateEveningAuckland = new Date('2026-12-02T10:30:00Z');
  // One hour later it is already the next day in Auckland, still Dec 2 in UTC.
  const pastMidnightAuckland = new Date('2026-12-02T11:30:00Z');

  it('uses the local calendar date of the timezone', () => {
    expect(todayInTimeZone('Pacific/Auckland', lateEveningAuckland)).toBe('2026-12-02');
    expect(todayInTimeZone('Pacific/Auckland', pastMidnightAuckland)).toBe('2026-12-03');
    expect(todayInTimeZone('UTC', pastMidnightAuckland)).toBe('2026-12-02');
  });

  it('handles the furthest-ahead and furthest-behind zones', () => {
    const instant = new Date('2026-12-02T11:30:00Z');
    expect(todayInTimeZone('Pacific/Kiritimati', instant)).toBe('2026-12-03'); // UTC+14
    expect(todayInTimeZone('Pacific/Pago_Pago', instant)).toBe('2026-12-02'); // UTC-11
    expect(todayInTimeZone('Pacific/Pago_Pago', new Date('2026-12-02T10:30:00Z'))).toBe(
      '2026-12-01',
    );
  });
});

describe('isValidTimeZone', () => {
  it('accepts IANA names', () => {
    expect(isValidTimeZone('Europe/Berlin')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
  });

  it('rejects unknown, empty and oversized names', () => {
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone('A'.repeat(65))).toBe(false);
  });
});

describe('calendar math', () => {
  it('validates real calendar dates', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2026-2-1')).toBe(false);
    expect(isIsoDate('not-a-date')).toBe(false);
  });

  it('adds days across months, years and DST changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(diffDays('2026-11-03', '2026-12-02')).toBe(29);
  });

  it('lists every date in a range, both ends included', () => {
    expect(dateRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(() => dateRange('2026-12-02', '2026-12-01')).toThrow(RangeError);
  });
});

describe('weekBuckets', () => {
  it('splits 91 days into 13 full weeks ending on the end date', () => {
    const to = '2026-12-02';
    const from = addDays(to, -90);
    const buckets = weekBuckets(from, to);
    expect(buckets).toHaveLength(13);
    expect(buckets[0]).toEqual({ from, to: addDays(from, 6) });
    expect(buckets.at(-1)).toEqual({ from: '2026-11-26', to });
    for (const b of buckets) expect(diffDays(b.from, b.to)).toBe(6);
  });

  it('makes the oldest bucket shorter when the range is not whole weeks', () => {
    const buckets = weekBuckets('2026-11-03', '2026-12-02'); // 30 days
    expect(buckets).toHaveLength(5);
    expect(buckets[0]).toEqual({ from: '2026-11-03', to: '2026-11-04' });
    expect(buckets.at(-1)).toEqual({ from: '2026-11-26', to: '2026-12-02' });
  });

  it('returns a single one-day bucket for a one-day range', () => {
    expect(weekBuckets('2026-12-02', '2026-12-02')).toEqual([
      { from: '2026-12-02', to: '2026-12-02' },
    ]);
  });
});

describe('date bounds', () => {
  const now = new Date('2026-12-02T12:00:00Z');

  it('allows 2000-01-01 through today + 365 days', () => {
    expect(maxDate('UTC', now)).toBe('2027-12-02');
    expect(isDateInBounds('2000-01-01', 'UTC', now)).toBe(true);
    expect(isDateInBounds('2027-12-02', 'UTC', now)).toBe(true);
  });

  it('rejects dates outside the range and invalid dates', () => {
    expect(isDateInBounds('1999-12-31', 'UTC', now)).toBe(false);
    expect(isDateInBounds('2027-12-03', 'UTC', now)).toBe(false);
    expect(isDateInBounds('2026-02-30', 'UTC', now)).toBe(false);
  });
});
