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
    <main className="flex min-h-dvh items-start justify-center px-4 py-12 sm:items-center">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2">
          <Flame aria-hidden className="size-7 text-accent" />
          <span className="text-lg font-semibold">Ember</span>
        </div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <div className="mt-2 text-ink-muted">{description}</div>}
        <div className="mt-6">{children}</div>
        {footer && <div className="mt-6 text-sm text-ink-muted">{footer}</div>}
        <p className="mt-8 text-sm text-ink-muted">
          <TextLink href="/privacy">Privacy</TextLink>: what Ember stores and how to delete it
        </p>
      </div>
    </main>
  );
}
