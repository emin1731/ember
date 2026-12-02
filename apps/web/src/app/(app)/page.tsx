'use client';

import { todayInTimeZone } from '@ember/shared';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { FullPageSpinner } from '@/components/ui/spinner';
import { useMe } from '@/lib/api/queries';

/** `/` opens today's dashboard; "today" comes from the user's timezone setting, not the browser. */
export default function HomePage() {
  const router = useRouter();
  const me = useMe();

  useEffect(() => {
    if (me.data) router.replace(`/day/${todayInTimeZone(me.data.timezone)}`);
  }, [me.data, router]);

  return <FullPageSpinner />;
}
