import type { Metadata } from 'next';
import { FoodsPage } from '@/components/foods/foods-page';

export const metadata: Metadata = { title: 'Foods · Ember' };

export default function Page() {
  return <FoodsPage />;
}
