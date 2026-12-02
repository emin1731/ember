/**
 * Content-Security-Policy for pages (spec §9). The nonce lets Next.js's own inline scripts run;
 * `'strict-dynamic'` lets those scripts load the rest of the app. Styles need `'unsafe-inline'`
 * because React and Recharts set inline `style` attributes (a style nonce would disable it).
 */
export function buildCsp(nonce: string, isDev: boolean): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  return directives.join('; ');
}

export function createNonce(): string {
  return btoa(crypto.randomUUID());
}
