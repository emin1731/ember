import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { Alert } from '@/components/ui/alert';
import { TextLink } from '@/components/ui/text-link';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Choose a new password · Ember' };

export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const token = param((await searchParams).token);
  return (
    <AuthCard title="Choose a new password">
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <Alert tone="error">
          This link is incomplete. <TextLink href="/forgot-password">Request a new one</TextLink>.
        </Alert>
      )}
    </AuthCard>
  );
}
