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
  const border = tone === 'danger' ? 'ring-1 ring-danger/30' : '';
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-[var(--radius-card)] bg-card p-5 shadow-card sm:p-6 ${border}`}
    >
      <h2 id={headingId} className="text-base font-semibold tracking-tight">
        {title}
      </h2>
      {description && <div className="mt-1 text-sm text-ink-muted">{description}</div>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
