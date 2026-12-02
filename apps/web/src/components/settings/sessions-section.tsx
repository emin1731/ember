'use client';

import { Button } from '@/components/ui/button';
import { useLogout } from '@/lib/api/use-logout';

export function SessionsSection() {
  const logout = useLogout();
  const logoutAll = useLogout({ everywhere: true });

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Button variant="secondary" loading={logout.isPending} onClick={() => logout.mutate()}>
        Log out
      </Button>
      <Button variant="secondary" loading={logoutAll.isPending} onClick={() => logoutAll.mutate()}>
        Log out everywhere
      </Button>
    </div>
  );
}
