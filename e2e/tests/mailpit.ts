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
 * Waits until at least `count` emails to `to` with `subject` arrived, and returns the path and
 * query of the first link to `path` (e.g. `/verify-email?token=…`) in the newest one, so it works
 * on any base URL. Pass `count` when an earlier email with the same subject exists, or the newest
 * one may not have arrived yet.
 */
export async function linkFromEmail(
  request: APIRequestContext,
  to: string,
  subject: string,
  path: string,
  count = 1,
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
        if (!newest || search.messages.length < count) return undefined;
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
