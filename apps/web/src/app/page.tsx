'use client';

import { healthResponseSchema } from '@ember/shared';
import { useQuery } from '@tanstack/react-query';
import { Flame } from 'lucide-react';
import { apiFetch } from '@/lib/api/client';

/** Placeholder home page until the dashboard lands (M2.10): shows whether the API is reachable. */
export default function HomePage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => apiFetch('/health', { signal, schema: healthResponseSchema }),
  });

  const status = health.isPending
    ? 'checking…'
    : health.isError
      ? 'unreachable'
      : health.data.status;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-4">
      <Flame aria-hidden className="size-10 text-accent" />
      <h1 className="text-2xl font-semibold">Ember</h1>
      <p className="text-ink-muted">
        API: <span data-testid="api-status">{status}</span>
      </p>
    </main>
  );
}
