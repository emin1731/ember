import type { Metadata } from 'next';
import { EditFood } from '@/components/foods/food-editor';

export const metadata: Metadata = { title: 'Edit food · Ember' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditFood id={id} />;
}
