import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { VerifyEmail } from '@/components/auth/verify-email';
import { Alert } from '@/components/ui/alert';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Confirm email · Ember' };

export default async function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
  const token = param((await searchParams).token);
  return (
    <AuthCard title="Confirming your email">
      {token ? <VerifyEmail token={token} /> : <Alert tone="error">This link is incomplete.</Alert>}
    </AuthCard>
  );
}
