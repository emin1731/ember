'use client';

import { todayInTimeZone } from '@ember/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Spinner } from '@/components/ui/spinner';
import { useMe } from '@/lib/api/queries';
import { statsApi, statsKeys } from '@/lib/api/stats';
import { errorMessage } from '@/lib/forms';
import {
  chartPoints,
  parseEnd,
  parsePeriod,
  PERIOD_OPTIONS,
  periodRange,
  rangeLabel,
  shiftEnd,
  statsHref,
} from '@/lib/stats';
import { CaloriesBarChart } from './calories-bar-chart';
import { StatsSummary } from './stats-summary';

const arrow =
  'flex size-11 items-center justify-center rounded-full bg-surface text-ink shadow-raised hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-disabled:pointer-events-none aria-disabled:opacity-40';

function ArrowLink({ href, label, icon }: { href: string | null; label: string; icon: ReactNode }) {
  return href ? (
    <Link href={href} aria-label={label} className={arrow}>
      {icon}
    </Link>
  ) : (
    <span role="link" aria-label={label} aria-disabled="true" className={arrow}>
      {icon}
    </span>
  );
}

/** Statistics (spec §3.7): Week / Month / 3 Months ending on a date, chart and summary. */
export function StatsPage({
  period: periodParam,
  end: endParam,
}: {
  period?: string;
  end?: string;
}) {
  const { data: me } = useMe();
  const router = useRouter();
  const today = me ? todayInTimeZone(me.timezone) : null;
  const period = parsePeriod(periodParam);
  const end = today ? parseEnd(endParam, period, today) : null;
  const range = end ? periodRange(period, end) : null;

  const stats = useQuery({
    queryKey: range ? statsKeys.range(range.from, range.to) : statsKeys.all,
    queryFn: ({ signal }) => statsApi.get(range!.from, range!.to, signal),
    enabled: range !== null,
    placeholderData: keepPreviousData,
  });

  if (!today || !end || !range) return null;
  const previous = shiftEnd(end, period, -1, today);
  const next = shiftEnd(end, period, 1, today);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4 md:py-6">
      <PageHeader
        title="Statistics"
        subtitle="Calories and macros over time, against your goals."
        actions={
          <SegmentedControl
            label="Period"
            options={PERIOD_OPTIONS}
            value={period}
            onChange={(value) => router.push(statsHref(value, end))}
          />
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <ArrowLink
          href={previous && statsHref(period, previous)}
          label="Previous period"
          icon={<ChevronLeft aria-hidden className="size-5" />}
        />
        <p className="min-w-0 px-2 text-center font-medium" aria-live="polite">
          {rangeLabel(range.from, range.to)}
        </p>
        <ArrowLink
          href={next && statsHref(period, next)}
          label="Next period"
          icon={<ChevronRight aria-hidden className="size-5" />}
        />
        {end !== today && (
          <Link
            href={statsHref(period, today)}
            className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-white shadow-raised hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Today
          </Link>
        )}
      </div>

      {stats.isPending ? (
        <div className="flex justify-center py-12 text-ink-muted">
          <Spinner />
        </div>
      ) : stats.isError ? (
        <Alert tone="error">{errorMessage(stats.error)}</Alert>
      ) : stats.data.daysLogged === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-card p-10 text-center text-ink-muted shadow-card">
          Nothing logged in this period.
        </p>
      ) : (
        // While another period loads, the previous one stays visible, dimmed.
        <div
          className={`flex flex-col gap-4 ${stats.isPlaceholderData ? 'opacity-60' : ''}`}
          aria-busy={stats.isPlaceholderData}
        >
          <CaloriesBarChart points={chartPoints(stats.data, period)} period={period} />
          <StatsSummary stats={stats.data} />
        </div>
      )}
    </main>
  );
}
