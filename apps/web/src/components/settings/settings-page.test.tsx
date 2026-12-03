import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { SettingsPage } from './settings-page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

const me = {
  id: '0193a5c2-0000-7000-8000-000000000001',
  email: 'a@b.co',
  displayName: 'Ann',
  timezone: 'UTC',
  emailVerified: true,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(exportResponse: Response) {
  const fetchFn = vi.fn((url: string) =>
    Promise.resolve(url === '/api/account/export' ? exportResponse : Response.json(me)),
  );
  vi.stubGlobal('fetch', fetchFn);
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() }),
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <SettingsPage />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { fetchFn, click };
}

describe('SettingsPage: export my data', () => {
  it('downloads the account export', async () => {
    const { fetchFn, click } = setup(
      new Response('{}', {
        headers: { 'Content-Disposition': 'attachment; filename="ember-account-2026-12-03.json"' },
      }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Export my data' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(fetchFn).toHaveBeenCalledWith('/api/account/export', expect.anything());
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      'ember-account-2026-12-03.json',
    );
  });

  it('says when the export is not possible right now', async () => {
    const { click } = setup(
      Response.json(
        {
          type: '/problems/rate-limited',
          title: 'Too many requests',
          status: 429,
          detail: 'Try again in 58 minutes.',
        },
        { status: 429 },
      ),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Export my data' }));
    expect(
      await screen.findByText('Could not download: Too many attempts. Try again in 58 minutes.'),
    ).toBeTruthy();
    expect(click).not.toHaveBeenCalled();
  });
});
