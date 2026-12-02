import { useId, type ReactNode } from 'react';

/** A titled section of a page, e.g. one block of the settings page. */
export function Card({
  title,
  description,
  children,
  tone = 'default',
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  tone?: 'default' | 'danger';
}) {
  const border = tone === 'danger' ? 'border-danger/40' : 'border-line';
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-[var(--radius-card)] border ${border} p-4 sm:p-6`}
    >
      <h2 id={headingId} className="text-base font-semibold">
        {title}
      </h2>
      {description && <div className="mt-1 text-sm text-ink-muted">{description}</div>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
