import type { Metadata } from 'next';
import { EditRecipe } from '@/components/recipes/recipe-editor';

export const metadata: Metadata = { title: 'Edit recipe · Ember' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditRecipe id={id} />;
}
