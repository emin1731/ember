'use client';

import type { CopyEntriesRequest } from '@ember/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { errorMessage } from '../forms';
import { dayKey, entriesApi } from './entries';
import { foodKeys } from './foods';
import { statsKeys } from './stats';

/** Copies a meal or a day (spec §3.4) and reports how many entries were added. */
export function useCopyEntries() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (request: CopyEntriesRequest) => entriesApi.copy(request),
    onSuccess: ({ items }, request) => {
      void queryClient.invalidateQueries({ queryKey: dayKey(request.toDate) });
      void queryClient.invalidateQueries({ queryKey: foodKeys.recent });
      void queryClient.invalidateQueries({ queryKey: statsKeys.all });
      toast.show({
        message:
          items.length === 0
            ? 'Nothing to copy there.'
            : `Copied ${items.length} ${items.length === 1 ? 'entry' : 'entries'}`,
        tone: items.length === 0 ? 'info' : 'success',
      });
    },
    onError: (error) =>
      toast.show({ message: `Could not copy: ${errorMessage(error)}`, tone: 'error' }),
  });
}
