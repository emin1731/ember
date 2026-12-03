import { Flame } from 'lucide-react';
import type { ReactNode } from 'react';
import { TextLink } from '@/components/ui/text-link';

/** The centered single-card layout of the login, registration and email-link pages. */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3 px-2">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-ink text-white shadow-raised">
            <Flame aria-hidden className="size-5" />
          </span>
          <span className="font-display text-2xl uppercase tracking-wide">Ember</span>
        </div>
        <div className="rounded-[var(--radius-card)] bg-card p-6 shadow-card sm:p-8">
          <h1 className="font-display text-5xl uppercase leading-none tracking-wide">{title}</h1>
          {description && <div className="mt-3 text-ink-muted">{description}</div>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-sm text-ink-muted">{footer}</div>}
        </div>
        <p className="mt-6 px-2 text-sm text-ink-muted">
          <TextLink href="/privacy">Privacy</TextLink>: what Ember stores and how to delete it
        </p>
      </div>
    </main>
  );
}
