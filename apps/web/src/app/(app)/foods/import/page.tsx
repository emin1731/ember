import type { Metadata } from 'next';
import { ImportPage } from '@/components/foods/import-page';

export const metadata: Metadata = { title: 'Import foods · Ember' };

export default function Page() {
  return <ImportPage />;
}
