'use client';

import type { DayResponse, EntryResponse, UpdateEntryRequest } from '@ember/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { replaceEntry, withEntry, withoutEntry } from '../day';
import { errorMessage } from '../forms';
import { dayKey, entriesApi } from './entries';
import { statsKeys } from './stats';

/** Saves an entry edit and moves it between cached days when its date changed. */
export function useUpdateEntry() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ entry, patch }: { entry: EntryResponse; patch: UpdateEntryRequest }) =>
      entriesApi.update(entry.id, patch),
    onSuccess: (updated, { entry }) => {
      if (updated.date === entry.date) {
        queryClient.setQueryData<DayResponse>(
          dayKey(entry.date),
          (day) => day && replaceEntry(day, entry.id, updated),
        );
      } else {
        queryClient.setQueryData<DayResponse>(
          dayKey(entry.date),
          (day) => day && withoutEntry(day, entry.id),
        );
        queryClient.setQueryData<DayResponse>(
          dayKey(updated.date),
          (day) => day && withEntry(day, updated),
        );
      }
    },
    onError: (error) =>
      toast.show({ message: `Could not save: ${errorMessage(error)}`, tone: 'error' }),
    onSettled: (updated, _error, { entry }) => {
      void queryClient.invalidateQueries({ queryKey: dayKey(entry.date) });
      void queryClient.invalidateQueries({ queryKey: statsKeys.all });
      if (updated && updated.date !== entry.date)
        void queryClient.invalidateQueries({ queryKey: dayKey(updated.date) });
    },
  });
}
