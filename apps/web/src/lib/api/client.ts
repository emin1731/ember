import { problemDetailsSchema, type ProblemDetails } from '@ember/shared';
import type { z } from 'zod';

/** Header the API's CSRF guard requires on state-changing requests (spec §6). */
export const CSRF_HEADER = { 'X-Requested-With': 'ember' } as const;

/** An API error, carrying the RFC 9457 problem details the API returned. */
export class ApiError extends Error {
  constructor(readonly problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = 'ApiError';
  }

  get status(): number {
    return this.problem.status;
  }

  get type(): string {
    return this.problem.type;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiFetchOptions<T> {
  method?: Method;
  body?: unknown;
  /** A JSON body sent exactly as given (e.g. a pasted import file); used instead of `body`. */
  rawBody?: string;
  signal?: AbortSignal;
  /** Lets the request finish after the page is closed (used for deferred deletes). */
  keepalive?: boolean;
  /** Validates the response body; also gives the result its type. */
  schema?: z.ZodType<T>;
}

/** Calls the API at a path below `/api`, e.g. `apiFetch('/health')`. */
export async function apiFetch<T = unknown>(
  path: string,
  { method = 'GET', body, rawBody, signal, keepalive, schema }: ApiFetchOptions<T> = {},
): Promise<T> {
  const response = await send(path, { method, body, rawBody, signal, keepalive });
  // 204 and 202 responses have no body.
  const text = await response.text();
  if (text.length === 0) return undefined as T;
  const data: unknown = JSON.parse(text);
  return schema ? schema.parse(data) : (data as T);
}

/**
 * Downloads a file from the API (e.g. an export), with the same error handling as `apiFetch`.
 * The file name comes from the response's `Content-Disposition` header.
 */
export async function apiDownload(
  path: string,
  fallbackName = 'download.json',
): Promise<{ blob: Blob; filename: string }> {
  const response = await send(path, { method: 'GET' });
  return { blob: await response.blob(), filename: filenameOf(response) ?? fallbackName };
}

export function filenameOf(response: Response): string | null {
  const header = response.headers.get('Content-Disposition') ?? '';
  return /filename="([^"]+)"/.exec(header)?.[1] ?? null;
}

async function send(
  path: string,
  { method, body, rawBody, signal, keepalive }: Omit<ApiFetchOptions<unknown>, 'schema'>,
): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...CSRF_HEADER };
  if (body !== undefined || rawBody !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
      credentials: 'same-origin',
      signal,
      keepalive,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError({ type: 'about:blank', title: 'Network error', status: 0 });
  }

  if (!response.ok) throw await toApiError(response);
  return response;
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const parsed = problemDetailsSchema.safeParse(await response.json());
    if (parsed.success) return new ApiError(parsed.data);
  } catch {
    // Not JSON: fall through to a generic error.
  }
  return new ApiError({
    type: 'about:blank',
    title: response.statusText || 'Request failed',
    status: response.status,
  });
}
