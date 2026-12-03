'use client';

import { addDays, isIsoDate, maxDate, MIN_DATE, todayInTimeZone } from '@ember/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { formatDayLabel, relativeDay } from '@/lib/day-labels';

const arrow =
  'flex size-11 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-line hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-disabled:pointer-events-none aria-disabled:opacity-40';

/** Previous / next day, today, and a native date picker limited to the allowed range (spec §3.5). */
export function DateNavigator({
  date,
  timezone,
  actions,
}: {
  date: string;
  timezone: string;
  actions?: ReactNode;
}) {
  const router = useRouter();
  const today = todayInTimeZone(timezone);
  const min = MIN_DATE;
  const max = maxDate(timezone);
  const previous = addDays(date, -1);
  const next = addDays(date, 1);
  const relative = relativeDay(date, timezone);

  const dayLink = (target: string, enabled: boolean, label: string, icon: ReactNode) =>
    enabled ? (
      <Link href={`/day/${target}`} aria-label={label} className={arrow}>
        {icon}
      </Link>
    ) : (
      <span role="link" aria-label={label} aria-disabled="true" className={arrow}>
        {icon}
      </span>
    );

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-5xl uppercase leading-[0.9] tracking-wide sm:text-6xl">
          {relative ?? formatDayLabel(date, today)}
        </h1>
        {relative && <p className="mt-2 text-sm text-ink-muted">{formatDayLabel(date, today)}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {dayLink(
          previous,
          previous >= min,
          'Previous day',
          <ChevronLeft aria-hidden className="size-5" />,
        )}
        <label className="sr-only" htmlFor="day-picker">
          Go to date
        </label>
        <input
          id="day-picker"
          type="date"
          value={date}
          min={min}
          max={max}
          onChange={(event) => {
            const value = event.target.value;
            if (isIsoDate(value) && value >= min && value <= max) router.push(`/day/${value}`);
          }}
          className="min-h-11 rounded-full bg-surface px-4 text-base ring-1 ring-line sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        />
        {dayLink(next, next <= max, 'Next day', <ChevronRight aria-hidden className="size-5" />)}
        {date !== today && (
          <Link
            href={`/day/${today}`}
            className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-white hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Today
          </Link>
        )}
        {actions}
      </div>
    </div>
  );
}
