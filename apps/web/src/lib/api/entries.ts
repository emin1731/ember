import {
  dayResponseSchema,
  entryListResponseSchema,
  entryResponseSchema,
  type CopyEntriesRequest,
  type CreateEntryRequest,
  type EntryResponse,
  type QuickEntryRequestInput,
  type UpdateEntryRequest,
} from '@ember/shared';
import { apiFetch } from './client';

export const dayKey = (date: string) => ['day', date] as const;

export const entriesApi = {
  day: (date: string, signal?: AbortSignal) =>
    apiFetch(`/entries/day/${date}`, { signal, schema: dayResponseSchema }),
  create: (body: CreateEntryRequest): Promise<EntryResponse> =>
    apiFetch('/entries', { method: 'POST', body, schema: entryResponseSchema }),
  quick: (body: QuickEntryRequestInput): Promise<EntryResponse> =>
    apiFetch('/entries/quick', { method: 'POST', body, schema: entryResponseSchema }),
  update: (id: string, body: UpdateEntryRequest): Promise<EntryResponse> =>
    apiFetch(`/entries/${id}`, { method: 'PATCH', body, schema: entryResponseSchema }),
  /** `keepalive` lets a pending delete finish while the page is being closed. */
  remove: (id: string, { keepalive = false } = {}) =>
    apiFetch<void>(`/entries/${id}`, { method: 'DELETE', keepalive }),
  copy: (body: CopyEntriesRequest) =>
    apiFetch('/entries/copy', { method: 'POST', body, schema: entryListResponseSchema }),
};
