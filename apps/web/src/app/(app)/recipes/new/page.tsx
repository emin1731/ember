import type { Metadata } from 'next';
import { NewRecipe } from '@/components/recipes/recipe-editor';

export const metadata: Metadata = { title: 'New recipe · Ember' };

export default function Page() {
  return <NewRecipe />;
}
