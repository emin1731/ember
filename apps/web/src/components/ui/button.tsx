'use client';

import type { ComponentProps } from 'react';
import { useHydrated } from '@/lib/hooks/use-hydrated';
import { Spinner } from './spinner';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-white shadow-raised hover:bg-ink/85',
  secondary: 'bg-surface text-ink shadow-raised hover:bg-surface-muted',
  danger: 'bg-danger text-white shadow-raised hover:bg-danger/90',
  ghost: 'text-ink hover:bg-surface-muted',
};

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
  /** Shows a spinner and disables the button while an action runs. */
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  // Submit buttons stay disabled until React has hydrated. Before that, submitting would send the
  // form natively, without validation, and could put a password into a URL.
  const hydrated = useHydrated();
  return (
    <button
      type={type}
      disabled={disabled || loading || (type === 'submit' && !hydrated)}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}
