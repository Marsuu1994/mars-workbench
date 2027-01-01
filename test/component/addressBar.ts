/**
 * Next's router in a component test: `useSearchParams` follows the test
 * window's own address, through `history.pushState`, `replaceState` and the
 * browser's Back, as Next's does. A test file mocks the module with it:
 * `vi.mock('next/navigation', () => import('…/test/component/addressBar'))`.
 */
import {useMemo, useSyncExternalStore} from 'react';

const ADDRESS_CHANGE = 'test:address-change';

// The browser announces Back (popstate), but not these two
for (const method of ['pushState', 'replaceState'] as const) {
  const change = window.history[method].bind(window.history);
  window.history[method] = (...args) => {
    change(...args);
    window.dispatchEvent(new Event(ADDRESS_CHANGE));
  };
}

const subscribe = (onChange: () => void) => {
  window.addEventListener(ADDRESS_CHANGE, onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    window.removeEventListener(ADDRESS_CHANGE, onChange);
    window.removeEventListener('popstate', onChange);
  };
};

const readSearch = () => window.location.search;

export const useSearchParams = () => {
  const search = useSyncExternalStore(subscribe, readSearch);
  return useMemo(() => new URLSearchParams(search), [search]);
};
