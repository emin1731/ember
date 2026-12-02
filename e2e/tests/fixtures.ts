import { test as base, expect } from '@playwright/test';

declare global {
  interface Window {
    __cspViolations: string[];
  }
}

/**
 * Every test fails if the page reports a Content-Security-Policy violation, either through the
 * `securitypolicyviolation` event or a console error.
 */
export const test = base.extend<{ cspGuard: void }>({
  cspGuard: [
    async ({ page }, use) => {
      const consoleViolations: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) {
          consoleViolations.push(message.text());
        }
      });
      await page.addInitScript(() => {
        window.__cspViolations = [];
        document.addEventListener('securitypolicyviolation', (event) => {
          window.__cspViolations.push(`${event.violatedDirective}: ${event.blockedURI}`);
        });
      });

      await use();

      const eventViolations = page.isClosed()
        ? []
        : await page.evaluate(() => window.__cspViolations ?? []).catch(() => []);
      expect([...eventViolations, ...consoleViolations], 'CSP violations').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
