'use client';

import { PROBLEM_TYPES } from '@ember/shared';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/client';
import { isPublicPath, loginUrl } from '@/lib/routes';

/**
 * Spec §8.5: a lost session sends the user to the login page (and back afterwards), an unverified
 * email to the verify page. Full page loads also drop any cached data of the old session.
 */
function handleAuthErrors(error: unknown): void {
  if (!(error instanceof ApiError)) return;
  const { pathname, search } = window.location;
  if (error.type === PROBLEM_TYPES.unauthenticated && !isPublicPath(pathname)) {
    // Full page loads on purpose: they drop every cached query of the old session.
    window.location.assign(loginUrl(pathname + search));
  } else if (error.type === PROBLEM_TYPES.emailNotVerified && pathname !== '/verify-pending') {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/verify-pending');
  }
}

/** Retry once on network and server errors; never on 4xx answers. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 1;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: handleAuthErrors }),
        mutationCache: new MutationCache({ onError: handleAuthErrors }),
        defaultOptions: {
          queries: { staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
