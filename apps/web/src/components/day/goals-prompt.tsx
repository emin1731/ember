'use client';

import { useQuery } from '@tanstack/react-query';
import { Target } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { goalKeys, goalsApi } from '@/lib/api/goals';

const DISMISSED_KEY = 'ember:goals-prompt-dismissed';

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false; // storage unavailable (private mode, SSR): just show the prompt
  }
}

function rememberDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // Not persisted; the prompt comes back next visit, which is harmless.
  }
}

/**
 * Asks new users to set goals (spec §3.6) while they have none at all. "Not now" hides it on this
 * device; the summary card keeps a "Set goals" link either way.
 */
export function GoalsPrompt() {
  const goals = useQuery({
    queryKey: goalKeys.list,
    queryFn: ({ signal }) => goalsApi.list(signal),
  });
  const [dismissed, setDismissed] = useState(readDismissed);

  if (dismissed || !goals.data || goals.data.items.length > 0) return null;

  return (
    <section
      aria-labelledby="goals-prompt-title"
      className="flex flex-col gap-4 rounded-[var(--radius-card)] bg-card p-5 shadow-card sm:flex-row sm:items-center"
    >
      <span className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-white sm:flex">
        <Target aria-hidden className="size-6" />
      </span>
      <div className="flex-1">
        <h2 id="goals-prompt-title" className="font-semibold">
          Set your daily goals
        </h2>
        <p className="text-sm text-ink-muted">
          See how many calories and how much protein, carbs and fat are left each day.
        </p>
      </div>
      <div className="flex gap-2">
        <Link
          href="/goals"
          className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-white shadow-raised hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Set goals
        </Link>
        <Button
          variant="ghost"
          onClick={() => {
            rememberDismissed();
            setDismissed(true);
          }}
        >
          Not now
        </Button>
      </div>
    </section>
  );
}
