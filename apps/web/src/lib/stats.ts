import {
  addDays,
  isIsoDate,
  LIMITS,
  MIN_DATE,
  roundHalfUp,
  weekBuckets,
  type StatsDay,
  type StatsResponse,
} from '@ember/shared';

/** Spec §3.7 periods, each ending on the selected date. 3 Months is exactly 13 weeks. */
export const PERIODS = {
  week: { label: 'Week', days: 7 },
  month: { label: 'Month', days: 30 },
  '3m': { label: '3 Months', days: 91 },
} as const;
export type Period = keyof typeof PERIODS;

export const PERIOD_OPTIONS = (Object.keys(PERIODS) as Period[]).map((value) => ({
  value,
  label: PERIODS[value].label,
}));

export function parsePeriod(value: string | undefined): Period {
  return value !== undefined && value in PERIODS ? (value as Period) : 'week';
}

/** The earliest end date whose period still starts on or after 2000-01-01. */
function minEnd(period: Period): string {
  return addDays(MIN_DATE, PERIODS[period].days - 1);
}

/** A valid end date from the URL, kept between the first full period and today. */
export function parseEnd(value: string | undefined, period: Period, today: string): string {
  if (value === undefined || !isIsoDate(value) || value > today) return today;
  return value < minEnd(period) ? minEnd(period) : value;
}

export function periodRange(period: Period, end: string): { from: string; to: string } {
  return { from: addDays(end, -(PERIODS[period].days - 1)), to: end };
}

/**
 * The end date one period earlier (-1) or later (+1), stopping at today and at the first full
 * period after 2000-01-01; null when already there.
 */
export function shiftEnd(end: string, period: Period, step: -1 | 1, today: string): string | null {
  const target = addDays(end, step * PERIODS[period].days);
  if (step === 1) return end >= today ? null : target > today ? today : target;
  const first = minEnd(period);
  return end <= first ? null : target < first ? first : target;
}

export function statsHref(period: Period, end: string): string {
  return `/stats?period=${period}&end=${end}`;
}

export interface ChartPoint {
  /** The day, or the week's last day. */
  key: string;
  from: string;
  to: string;
  /** Calories of the day, or the week's average over logged days; null when nothing is logged. */
  calories: number | null;
  /** The day's goal, or the week's average over days with a goal; null without a goal. */
  goal: number | null;
  /** More than 10% over the goal: drawn in red and labelled "over goal". */
  over: boolean;
  /** A day opens its dashboard; a week opens the Week view ending on its last day. */
  href: string;
}

const isOver = (calories: number | null, goal: number | null) =>
  calories !== null && goal !== null && calories > goal * (1 + LIMITS.stats.withinGoalRatio);

/** Average to 1 decimal, or null without values. */
const mean = (values: number[]) =>
  values.length === 0
    ? null
    : roundHalfUp(values.reduce((sum, v) => sum + v, 0) / values.length, 1);

function dayPoint(day: StatsDay): ChartPoint {
  const calories = day.logged ? day.calories : null;
  return {
    key: day.date,
    from: day.date,
    to: day.date,
    calories,
    goal: day.goalCalories,
    over: isOver(calories, day.goalCalories),
    href: `/day/${day.date}`,
  };
}

/** Bars for the chart: one per day, or for 3 Months one per 7-day week (spec §3.7). */
export function chartPoints(stats: StatsResponse, period: Period): ChartPoint[] {
  if (period !== '3m') return stats.days.map(dayPoint);
  return weekBuckets(stats.from, stats.to).map((week) => {
    const days = stats.days.filter((d) => d.date >= week.from && d.date <= week.to);
    const calories = mean(days.filter((d) => d.logged).map((d) => d.calories));
    const goal = mean(days.flatMap((d) => (d.goalCalories === null ? [] : [d.goalCalories])));
    return {
      key: week.to,
      from: week.from,
      to: week.to,
      calories,
      goal,
      over: isOver(calories, goal),
      href: statsHref('week', week.to),
    };
  });
}

/** Round axis ticks from 0 to at least `max`: steps of 1, 2, 2.5 or 5 × 10ⁿ, about 4 of them. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 500, 1000];
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw)!;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

/** "18 of 21 days". */
export function daysText(count: number, total: number): string {
  return `${count} of ${total} ${total === 1 ? 'day' : 'days'}`;
}

const shortDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const withYear = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});
const utc = (date: string) => new Date(`${date}T00:00:00Z`);

/** Axis label: "Mon" in the week view, otherwise "Nov 3" (a week is labelled by its first day). */
export function pointLabel(point: ChartPoint, period: Period): string {
  return period === 'week' ? weekday.format(utc(point.from)) : shortDay.format(utc(point.from));
}

/** "Nov 3" for a day, "Nov 3 – Nov 9" for a week. */
export function pointTitle(point: ChartPoint): string {
  return point.from === point.to
    ? shortDay.format(utc(point.from))
    : `${shortDay.format(utc(point.from))} – ${shortDay.format(utc(point.to))}`;
}

/** "Nov 27 – Dec 3, 2026" (both years when they differ). */
export function rangeLabel(from: string, to: string): string {
  const start = from.slice(0, 4) === to.slice(0, 4) ? shortDay : withYear;
  return `${start.format(utc(from))} – ${withYear.format(utc(to))}`;
}
