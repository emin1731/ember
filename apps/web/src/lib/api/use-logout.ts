'use client';

import { useMutation } from '@tanstack/react-query';
import { authApi } from './auth';

/** Logs out (this session, or everywhere) and reloads into the login page with an empty cache. */
export function useLogout({ everywhere = false } = {}) {
  return useMutation({
    mutationFn: everywhere ? authApi.logoutAll : authApi.logout,
    // Full page load on purpose: drops every cached query of the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSettled: () => window.location.assign('/login?notice=logged-out'),
  });
}
