import type { Metadata } from 'next';
import { VerifyPending } from '@/components/auth/verify-pending';

export const metadata: Metadata = { title: 'Confirm your email · Ember' };

export default function VerifyPendingPage() {
  return <VerifyPending />;
}
