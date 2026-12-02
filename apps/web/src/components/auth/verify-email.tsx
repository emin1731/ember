'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Alert } from '@/components/ui/alert';
import { FullPageSpinner } from '@/components/ui/spinner';
import { TextLink } from '@/components/ui/text-link';
import { authApi } from '@/lib/api/auth';
import { meQuery } from '@/lib/api/queries';
import { useTokenAction } from './use-token-action';

export function VerifyEmail({ token }: { token: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const verify = useTokenAction(token, authApi.verifyEmail);

  useEffect(() => {
    if (!verify.isSuccess) return;
    // Logged in → straight to the app; otherwise log in first.
    queryClient
      .fetchQuery({ ...meQuery, staleTime: 0 })
      .then(() => router.replace('/'))
      .catch(() => router.replace('/login?notice=verified'));
  }, [verify.isSuccess, queryClient, router]);

  if (verify.isError) {
    return (
      <Alert tone="error">
        This link is invalid or has expired. Log in to request a new one.{' '}
        <TextLink href="/login">Log in</TextLink>
      </Alert>
    );
  }
  return <FullPageSpinner label="Confirming your email" />;
}
