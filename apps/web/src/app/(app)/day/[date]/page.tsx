import { isIsoDate } from '@ember/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const metadata: Metadata = { title: 'Today · Ember' };

const dateFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** The daily dashboard. Placeholder until food logging lands (roadmap M4). */
export default async function DayPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!isIsoDate(date)) notFound();

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="text-xl font-semibold">{dateFormat.format(new Date(`${date}T00:00:00Z`))}</h1>
      <p className="mt-6 rounded-[var(--radius-card)] border border-dashed border-line p-6 text-center text-ink-muted">
        Nothing logged for this day yet.
      </p>
    </main>
  );
}
