'use client';

import {useEffect, useRef} from 'react';
import {useRouter} from 'next/navigation';
import {AWAY_LIMIT_MS} from './constants';

/**
 * Reloads the page's data when the user comes back to the page after more than
 * a minute away: another tab, app or window was in front, or the phone was
 * locked. A new day and what Claude wrote meanwhile show up that way.
 */
export function useRefreshOnReturn() {
  const router = useRouter();
  const leftAtRef = useRef<number | null>(null);

  useEffect(() => {
    const leave = () => {
      leftAtRef.current ??= Date.now();
    };
    const comeBack = () => {
      const leftAt = leftAtRef.current;
      const isDataOld = leftAt !== null && Date.now() - leftAt > AWAY_LIMIT_MS;
      // A refresh that fails navigates, which would swap the page for the
      // browser's offline error: the time away is kept for the next return
      if (isDataOld && !navigator.onLine) return;
      leftAtRef.current = null;
      if (isDataOld) router.refresh();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') leave();
      else comeBack();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    // A window that is only behind another one never turns hidden
    window.addEventListener('blur', leave);
    window.addEventListener('focus', comeBack);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', comeBack);
    };
  }, [router]);
}
