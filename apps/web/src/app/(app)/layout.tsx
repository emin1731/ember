'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { AppShell } from '@/components/app/app-shell';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FullPageSpinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api/client';
import { useMe } from '@/lib/api/queries';
import { errorMessage } from '@/lib/forms';

/**
 * Everything behind login. The app shell is shown only to logged-in, verified users (spec §8.1);
 * a missing session is sent to /login by the global API error handler.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const me = useMe();

  useEffect(() => {
    if (me.data && !me.data.emailVerified) router.replace('/verify-pending');
  }, [me.data, router]);

  if (me.isError && !(me.error instanceof ApiError && me.error.status === 401)) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
        <Alert tone="error">{errorMessage(me.error)}</Alert>
        <Button variant="secondary" onClick={() => me.refetch()}>
          Try again
        </Button>
      </main>
    );
  }
  if (!me.data?.emailVerified) return <FullPageSpinner />;
  return <AppShell>{children}</AppShell>;
}
