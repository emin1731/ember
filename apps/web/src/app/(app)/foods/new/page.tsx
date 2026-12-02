import type { Metadata } from 'next';
import { NewFood } from '@/components/foods/food-editor';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = { title: 'New food · Ember' };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  return <NewFood initialName={param((await searchParams).name)} />;
}
