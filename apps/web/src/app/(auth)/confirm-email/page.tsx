import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { ConfirmEmail } from '@/components/auth/confirm-email';
import { Alert } from '@/components/ui/alert';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Confirm new email · Ember' };

export default async function ConfirmEmailPage({ searchParams }: { searchParams: SearchParams }) {
  const token = param((await searchParams).token);
  return (
    <AuthCard title="Confirm your new email">
      {token ? (
        <ConfirmEmail token={token} />
      ) : (
        <Alert tone="error">This link is incomplete.</Alert>
      )}
    </AuthCard>
  );
}
