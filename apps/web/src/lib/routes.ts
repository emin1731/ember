/**
 * Pages that work without a session (the proxy never redirects them to /login). `/verify-pending`
 * is not one of them: it needs a session, it just doesn't need a verified email.
 */
export const PUBLIC_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/confirm-email',
  '/privacy',
] as const;

/** Session cookie names: production uses the `__Host-` prefix. */
export const SESSION_COOKIES = ['__Host-ember_session', 'ember_session'] as const;

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * Where to go after login. Only same-site paths are allowed, so `?next=` can't be used to send
 * people to another site (open redirect).
 */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return fallback;
  }
  return next;
}

export function loginUrl(next?: string): string {
  return next && next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login';
}
