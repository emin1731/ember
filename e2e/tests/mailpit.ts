import { expect, type APIRequestContext } from '@playwright/test';

/**
 * Mailpit's HTTP API. Defaults to the production-like e2e stack (docker-compose.e2e.yml); set
 * E2E_MAILPIT_URL=http://localhost:8025 to run against the dev stack.
 */
export const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8026';

interface MailpitSearch {
  messages: { ID: string; Subject: string }[];
}

/**
 * Waits for the newest email to `to` whose subject contains `subject`, and returns the path and
 * query of its first link to `path` (e.g. `/verify-email?token=…`), so it works on any base URL.
 */
export async function linkFromEmail(
  request: APIRequestContext,
  to: string,
  subject: string,
  path: string,
): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const search = (await (
          await request.get(`${MAILPIT_URL}/api/v1/search`, {
            params: { query: `to:"${to}" subject:"${subject}"` },
          })
        ).json()) as MailpitSearch;
        const newest = search.messages[0];
        if (!newest) return undefined;
        const message = (await (
          await request.get(`${MAILPIT_URL}/api/v1/message/${newest.ID}`)
        ).json()) as { Text: string };
        const match = new RegExp(`https?://[^\\s]+(${path}\\?token=[A-Za-z0-9_-]+)`).exec(
          message.Text,
        );
        link = match?.[1];
        return link;
      },
      { message: `email "${subject}" to ${to}`, timeout: 15_000 },
    )
    .toBeTruthy();
  return link!;
}

export function uniqueEmail(label: string): string {
  return `e2e-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}
