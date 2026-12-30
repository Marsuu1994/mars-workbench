'use client';

import {useEffect, useRef} from 'react';
import {useRouter} from 'next/navigation';
import {formatKanbanISODate} from '@/utils/dateUtils';

/**
 * Reloads the page's data when the user comes back to it on a later day (in
 * KANBAN_TZ) than its data is from, such as a board left open overnight.
 * `data` is what the server sent: each new answer starts the day over.
 */
export function useRefreshOnNewDay(data: unknown) {
  const router = useRouter();
  const dataDayRef = useRef<string | null>(null);

  useEffect(() => {
    dataDayRef.current = formatKanbanISODate(new Date());
  }, [data]);

  useEffect(() => {
    const refreshIfNewDay = () => {
      if (document.visibilityState !== 'visible') return;
      if (formatKanbanISODate(new Date()) !== dataDayRef.current) {
        router.refresh();
      }
    };
    document.addEventListener('visibilitychange', refreshIfNewDay);
    // A window that was only behind another one never turned hidden
    window.addEventListener('focus', refreshIfNewDay);
    return () => {
      document.removeEventListener('visibilitychange', refreshIfNewDay);
      window.removeEventListener('focus', refreshIfNewDay);
    };
  }, [router]);
}
