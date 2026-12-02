import { LIMITS } from './limits.js';

/** A calendar date as `YYYY-MM-DD`. Dates are never JavaScript `Date` objects in Ember. */
export type IsoDate = string;

export const MIN_DATE: IsoDate = LIMITS.dates.min;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function toUtcMs(date: IsoDate): number {
  const match = ISO_DATE_RE.exec(date);
  if (!match) throw new RangeError(`Invalid date: ${date}`);
  const [, y, m, d] = match;
  const ms = Date.UTC(Number(y), Number(m) - 1, Number(d));
  if (fromUtcMs(ms) !== date) throw new RangeError(`Invalid date: ${date}`);
  return ms;
}

function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

/** True for a real calendar date in `YYYY-MM-DD` form (e.g. rejects `2026-02-30`). */
export function isIsoDate(value: string): boolean {
  try {
    toUtcMs(value);
    return true;
  } catch {
    return false;
  }
}

/** True for a timezone name the runtime's Intl data knows (IANA names such as `Europe/Berlin`). */
export function isValidTimeZone(tz: string): boolean {
  if (tz.length === 0 || tz.length > LIMITS.timezone.maxLength) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Today's calendar date in the given timezone. The single source of "today" for web and API. */
export function todayInTimeZone(tz: string, now: Date = new Date()): IsoDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(date) + days * MS_PER_DAY);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function diffDays(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / MS_PER_DAY);
}

/** Every date from `from` to `to`, both included. */
export function dateRange(from: IsoDate, to: IsoDate): IsoDate[] {
  const days = diffDays(from, to);
  if (days < 0) throw new RangeError(`Range start ${from} is after end ${to}`);
  return Array.from({ length: days + 1 }, (_, i) => addDays(from, i));
}

export interface DateBucket {
  from: IsoDate;
  to: IsoDate;
}

/**
 * Splits a range into 7-day buckets counted back from `to`, returned oldest first.
 * The oldest bucket is shorter when the range is not a whole number of weeks.
 */
export function weekBuckets(from: IsoDate, to: IsoDate): DateBucket[] {
  if (diffDays(from, to) < 0) throw new RangeError(`Range start ${from} is after end ${to}`);
  const buckets: DateBucket[] = [];
  let end = to;
  while (diffDays(from, end) >= 0) {
    const start = addDays(end, -6);
    buckets.unshift({ from: diffDays(from, start) < 0 ? from : start, to: end });
    end = addDays(end, -7);
  }
  return buckets;
}

/** The latest date that can be logged or used as a goal date: today + 365 days. */
export function maxDate(tz: string, now: Date = new Date()): IsoDate {
  return addDays(todayInTimeZone(tz, now), LIMITS.dates.maxDaysAhead);
}

/** True when `date` is between 2000-01-01 and today + 365 days in the user's timezone. */
export function isDateInBounds(date: IsoDate, tz: string, now: Date = new Date()): boolean {
  return isIsoDate(date) && date >= MIN_DATE && date <= maxDate(tz, now);
}
