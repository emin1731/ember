import type { Metadata } from 'next';
import { StatsPage } from '@/components/stats/stats-page';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Statistics · Ember' };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  return <StatsPage period={param(params.period)} end={param(params.end)} />;
}
