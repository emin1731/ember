import { statsResponseSchema } from '@ember/shared';
import { apiFetch } from './client';

export const statsKeys = {
  all: ['stats'] as const,
  range: (from: string, to: string) => ['stats', from, to] as const,
};

export const statsApi = {
  get: (from: string, to: string, signal?: AbortSignal) =>
    apiFetch(`/stats?from=${from}&to=${to}`, { signal, schema: statsResponseSchema }),
};
