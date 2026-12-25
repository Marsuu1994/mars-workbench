import type {Metadata} from 'next';

/** The app installed from any page but Dump: it opens on the Board. */
export const APP_MANIFEST_PATH = '/manifest.json';

/** The app installed from the Dump page: it opens straight on Dump. */
export const DUMP_MANIFEST_PATH = '/manifest-dump.json';

/**
 * How an installed app looks on iOS, where `title` is the name under its home
 * screen icon. A page that sets `appleWebApp` replaces the root layout's whole
 * object, so both build theirs here.
 */
export const buildAppleWebApp = (title: string): Metadata['appleWebApp'] => ({
  capable: true,
  // Workaround (iOS): opaque, because with "black-translucent" iOS lays
  // out the standalone viewport short by the status-bar height at launch
  // (until the first scroll gesture), which floats the fixed dock above
  // the screen bottom. We never draw content under the status bar anyway.
  statusBarStyle: 'black',
  title,
});
