import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { downloadFile } from './import-export';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('downloadFile', () => {
  it('saves the response under the name from Content-Disposition', async () => {
    const fetchFn = vi.fn(() =>
      Promise.resolve(
        new Response('{"version":1,"foods":[]}', {
          headers: {
            'Content-Type': 'application/json',
            'Content-Disposition': 'attachment; filename="ember-foods-2026-12-03.json"',
          },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchFn);
    const createObjectURL = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    expect(await downloadFile('/foods/export')).toBe('ember-foods-2026-12-03.json');
    expect(fetchFn).toHaveBeenCalledWith(
      '/api/foods/export',
      expect.objectContaining({ method: 'GET' }),
    );
    const saved = click.mock.contexts[0] as HTMLAnchorElement | undefined;
    expect(saved?.download).toBe('ember-foods-2026-12-03.json');
    expect(saved?.href).toBe('blob:x');
    expect(saved?.isConnected).toBe(false);
  });

  it('throws the API error instead of saving it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          Response.json(
            { type: '/problems/rate-limited', title: 'Too many requests', status: 429 },
            { status: 429 },
          ),
        ),
      ),
    );
    await expect(downloadFile('/account/export')).rejects.toBeInstanceOf(ApiError);
  });
});
