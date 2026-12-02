'use client';

import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

/**
 * Runs a one-time email-link action (verify email, confirm email change) when the page opens.
 * A ref keeps React's development double-mount from using the single-use token twice.
 */
export function useTokenAction(token: string, action: (token: string) => Promise<void>) {
  const mutation = useMutation({ mutationFn: action });
  const started = useRef(false);
  const { mutate } = mutation;

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    mutate(token);
  }, [mutate, token]);

  return mutation;
}
