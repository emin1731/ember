import { queryOptions, useQuery } from '@tanstack/react-query';
import { authApi } from './auth';

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: ({ signal }) => authApi.me(signal),
  staleTime: 60_000,
});

/** The logged-in user; errors with status 401 when there is no session. */
export function useMe() {
  return useQuery(meQuery);
}
