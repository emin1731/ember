import { isIsoDate } from '@ember/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DayView } from '@/components/day/day-view';

export const metadata: Metadata = { title: 'Day · Ember' };

export default async function DayPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!isIsoDate(date)) notFound();
  return <DayView date={date} />;
}
