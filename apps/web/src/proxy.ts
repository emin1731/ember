import { NextResponse, type NextRequest } from 'next/server';
import { buildCsp, createNonce } from './lib/csp';
import { isPublicPath, loginUrl, SESSION_COOKIES } from './lib/routes';

/**
 * Runs before every page request (Next.js 16 proxy):
 * 1. Without a session cookie, app pages redirect to /login. Only the cookie's presence is checked
 *    (no API call); the app layout verifies the session itself.
 * 2. Sets a fresh CSP nonce; Next.js reads the policy from the request headers and adds the nonce
 *    to its scripts.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name));
  if (!hasSession && !isPublicPath(pathname)) {
    return NextResponse.redirect(new URL(loginUrl(pathname + search), request.nextUrl));
  }

  const csp = buildCsp(createNonce(), process.env.NODE_ENV === 'development');
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Everything except the API (proxied to NestJS) and static assets.
      source:
        '/((?!api|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|icons/|manifest.webmanifest|robots.txt).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
