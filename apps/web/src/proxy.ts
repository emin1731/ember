import { NextResponse, type NextRequest } from 'next/server';
import { buildCsp, createNonce } from './lib/csp';

/**
 * Runs before every page request (Next.js 16 proxy). Sets a fresh CSP nonce; Next.js reads the
 * policy from the request headers and adds the nonce to its scripts. The session-cookie redirect
 * for app routes is added in M2.10.
 */
export function proxy(request: NextRequest) {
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
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
