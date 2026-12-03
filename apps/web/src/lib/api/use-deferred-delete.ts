'use client';

import { PROBLEM_TYPES, type DayResponse, type EntryResponse } from '@ember/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useToast } from '@/components/ui/toast';
import { withEntry, withoutEntry } from '../day';
import { errorMessage } from '../forms';
import { ApiError } from './client';
import { dayKey, entriesApi } from './entries';
import { statsKeys } from './stats';

export const UNDO_WINDOW_MS = 5_000;

/** Deletes waiting for their undo window, by entry id. The function sends the delete now. */
const pending = new Map<string, () => void>();
let listening = false;

function flushPending(): void {
  for (const send of [...pending.values()]) send();
}

/** Pending deletes go out at once (with keepalive) when the page is hidden or closed (spec §8.3). */
function listenForPageExit(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPending();
  });
  window.addEventListener('pagehide', flushPending);
}

/** Hides entries whose delete is pending, so a refetch during the undo window can't bring them back. */
export function hidePendingDeletes(day: DayResponse): DayResponse {
  if (pending.size === 0) return day;
  return [...pending.keys()].reduce(withoutEntry, day);
}

/**
 * Delete with undo (spec §3.4, §8.3): the entry disappears at once and a toast offers Undo for
 * 5 seconds. Undo puts it back without any request; otherwise the DELETE is sent exactly once
 * when the toast closes, or straight away if the page is hidden first. On failure it reappears.
 */
export function useDeferredDelete() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useCallback(
    (entry: EntryResponse) => {
      listenForPageExit();
      const key = dayKey(entry.date);
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<DayResponse>(key, (day) => day && withoutEntry(day, entry.id));

      let settled = false;
      let toastId = 0;
      const restore = () =>
        queryClient.setQueryData<DayResponse>(key, (day) => day && withEntry(day, entry));

      const send = (keepalive: boolean) => {
        if (settled) return;
        settled = true;
        pending.delete(entry.id);
        entriesApi.remove(entry.id, { keepalive }).then(
          () => {
            void queryClient.invalidateQueries({ queryKey: key });
            void queryClient.invalidateQueries({ queryKey: statsKeys.all });
          },
          (error: unknown) => {
            // Already gone on the server: nothing to undo.
            if (error instanceof ApiError && error.type === PROBLEM_TYPES.notFound) return;
            restore();
            toast.show({
              message: `Could not delete ${entry.name}: ${errorMessage(error)}`,
              tone: 'error',
            });
          },
        );
      };

      pending.set(entry.id, () => {
        send(true);
        toast.dismiss(toastId);
      });
      toastId = toast.show({
        message: `Deleted ${entry.name}`,
        durationMs: UNDO_WINDOW_MS,
        action: { label: 'Undo', onClick: () => {} },
        onClose: (reason) => {
          if (reason !== 'action') return send(false);
          if (settled) return;
          settled = true;
          pending.delete(entry.id);
          restore();
        },
      });
    },
    [queryClient, toast],
  );
}
