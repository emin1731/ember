'use client';

import { CalendarDays, ChartColumn, Flame, Salad, Settings, Target } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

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

/** Top navigation bar on desktop, bottom tab bar on mobile (spec §8.2). */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 hidden border-b border-line bg-surface/95 backdrop-blur md:block">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-4">
          <div className="flex items-center gap-2">
            <Flame aria-hidden className="size-6 text-accent" />
            <span className="font-semibold">Ember</span>
          </div>
          <ul className="ml-auto flex items-center gap-1">
            {NAV.map(({ href, label, Icon, active }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active(pathname) ? 'page' : undefined}
                  className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent aria-[current=page]:bg-surface-muted aria-[current=page]:text-accent-strong"
                >
                  <Icon aria-hidden className="size-5" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <div className="pb-20 md:pb-0">{children}</div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="flex">
          {NAV.map(({ href, label, Icon, active }) => (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active(pathname) ? 'page' : undefined}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-ink-muted aria-[current=page]:text-accent-strong"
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
