'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FullPageSpinner } from '@/components/ui/spinner';
import { authApi } from '@/lib/api/auth';
import { useMe } from '@/lib/api/queries';
import { useLogout } from '@/lib/api/use-logout';
import { errorMessage } from '@/lib/forms';
import { AuthCard } from './auth-card';
import { DeleteAccountForm } from './delete-account-form';

/** What a logged-in user with an unverified email sees instead of the app (spec §3.1). */
export function VerifyPending() {
  const router = useRouter();
  const me = useMe();
  const logout = useLogout();
  const [showDelete, setShowDelete] = useState(false);
  const resend = useMutation({ mutationFn: authApi.resendVerification });

  useEffect(() => {
    if (me.data?.emailVerified) router.replace('/');
  }, [me.data, router]);

  if (!me.data || me.data.emailVerified) return <FullPageSpinner />;

  return (
    <AuthCard
      title="Confirm your email"
      description={
        <>
          We sent a link to <strong className="text-ink">{me.data.email}</strong>. Open it to start
          using Ember.
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {resend.isSuccess && <Alert tone="success">We sent you a new link.</Alert>}
        {resend.isError && <Alert tone="error">{errorMessage(resend.error)}</Alert>}
        <Button variant="secondary" loading={resend.isPending} onClick={() => resend.mutate()}>
          Send a new link
        </Button>
        <Button variant="ghost" loading={logout.isPending} onClick={() => logout.mutate()}>
          Log out
        </Button>
        <div className="mt-4 border-t border-line pt-4">
          {showDelete ? (
            <DeleteAccountForm />
          ) : (
            <p className="text-sm text-ink-muted">
              Signed up with the wrong address?{' '}
              <button
                type="button"
                className="font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
                onClick={() => setShowDelete(true)}
              >
                Delete this account
              </button>{' '}
              and register again.
            </p>
          )}
        </div>
      </div>
    </AuthCard>
  );
}
