import { healthResponseSchema } from '@ember/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch } from './client';

function mockFetch(response: Response) {
  const fn = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fn);
  return fn;
}

/** Awaits a call that should fail and returns its ApiError. */
async function apiErrorOf(call: Promise<unknown>): Promise<ApiError> {
  const error = await call.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiFetch', () => {
  it('calls /api with the CSRF header and parses the response with the schema', async () => {
    const fetchFn = mockFetch(Response.json({ status: 'ok' }));
    await expect(apiFetch('/health', { schema: healthResponseSchema })).resolves.toEqual({
      status: 'ok',
    });
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('/api/health');
    expect(init.headers['X-Requested-With']).toBe('ember');
    expect(init.credentials).toBe('same-origin');
  });

  it('sends JSON bodies', async () => {
    const fetchFn = mockFetch(new Response(null, { status: 204 }));
    await expect(apiFetch('/things', { method: 'POST', body: { a: 1 } })).resolves.toBeUndefined();
    const [, init] = fetchFn.mock.calls[0]!;
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers['Content-Type']).toBe('application/json');
  });

  it('turns problem details into an ApiError with field errors', async () => {
    mockFetch(
      Response.json(
        {
          type: '/problems/validation',
          title: 'Invalid request',
          status: 400,
          errors: [{ field: 'name', message: 'Required' }],
        },
        { status: 400 },
      ),
    );
    const error = await apiErrorOf(apiFetch('/foods', { method: 'POST', body: {} }));
    expect(error.type).toBe('/problems/validation');
    expect(error.problem.errors).toEqual([{ field: 'name', message: 'Required' }]);
  });

  it('handles non-JSON error responses', async () => {
    mockFetch(new Response('<html>Bad Gateway</html>', { status: 502, statusText: 'Bad Gateway' }));
    const error = await apiErrorOf(apiFetch('/health'));
    expect(error.status).toBe(502);
  });

  it('reports network failures as status 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const error = await apiErrorOf(apiFetch('/health'));
    expect(error.status).toBe(0);
  });
});
