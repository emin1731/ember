'use client';

import { CalendarDays, ChartColumn, Flame, Salad, Settings, Target } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useMe } from '@/lib/api/queries';

const NAV = [
  {
    href: '/',
    label: 'Today',
    Icon: CalendarDays,
    active: (p: string) => p === '/' || p.startsWith('/day'),
  },
  {
    href: '/foods',
    label: 'Foods',
    Icon: Salad,
    active: (p: string) => p.startsWith('/foods') || p.startsWith('/recipes'),
  },
  {
    href: '/stats',
    label: 'Stats',
    Icon: ChartColumn,
    active: (p: string) => p.startsWith('/stats'),
  },
  { href: '/goals', label: 'Goals', Icon: Target, active: (p: string) => p.startsWith('/goals') },
  {
    href: '/settings',
    label: 'Settings',
    Icon: Settings,
    active: (p: string) => p.startsWith('/settings'),
  },
];

/** "Ann Lee" → "AL"; one name → its first letter. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : parts.slice(0, 1);
  return letters.map((part) => part[0]!.toUpperCase()).join('') || '?';
}

/**
 * Top bar on desktop (logo, pill navigation, the user), a floating tab bar on mobile (spec §8.2).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: me } = useMe();

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 hidden bg-canvas/85 backdrop-blur-md md:block">
        <nav aria-label="Main" className="mx-auto flex h-20 max-w-6xl items-center gap-4 px-6">
          <div className="flex flex-1 items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-ink text-white shadow-raised">
              <Flame aria-hidden className="size-5" />
            </span>
            <span className="font-display text-2xl uppercase tracking-wide">Ember</span>
          </div>
          <ul className="flex items-center gap-1.5">
            {NAV.map(({ href, label, active }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active(pathname) ? 'page' : undefined}
                  className="flex min-h-11 items-center rounded-full bg-surface px-5 text-sm font-medium text-ink shadow-raised transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-[current=page]:bg-ink aria-[current=page]:text-white"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-1 justify-end">
            {me && (
              <Link
                href="/settings"
                aria-label={`Account: ${me.displayName}`}
                className="flex min-h-11 items-center gap-3 rounded-full py-1 pl-1 pr-3 hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <span
                  aria-hidden
                  className="flex size-11 items-center justify-center rounded-full bg-accent text-sm font-semibold text-ink"
                >
                  {initials(me.displayName)}
                </span>
                <span className="hidden min-w-0 flex-col leading-tight lg:flex">
                  <span className="truncate text-sm font-medium">{me.displayName}</span>
                  <span className="truncate text-xs text-ink-muted">{me.email}</span>
                </span>
              </Link>
            )}
          </div>
        </nav>
      </header>

      <header className="flex items-center justify-between px-4 pt-4 md:hidden">
        <div className="flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-ink text-white shadow-raised">
            <Flame aria-hidden className="size-5" />
          </span>
          <span className="font-display text-2xl uppercase tracking-wide">Ember</span>
        </div>
        {me && (
          <Link
            href="/settings"
            aria-label={`Account: ${me.displayName}`}
            className="flex size-11 items-center justify-center rounded-full bg-accent text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <span aria-hidden>{initials(me.displayName)}</span>
          </Link>
        )}
      </header>

      <div className="pb-28 md:pb-10">{children}</div>

      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 rounded-full bg-ink p-1.5 shadow-[0_20px_40px_-16px_rgb(17_20_19/0.6)] md:hidden"
      >
        <ul className="flex">
          {NAV.map(({ href, label, Icon, active }) => (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active(pathname) ? 'page' : undefined}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium text-night-muted focus-visible:outline-2 focus-visible:outline-white aria-[current=page]:bg-surface aria-[current=page]:text-ink"
              >
                <Icon aria-hidden className="size-5" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
