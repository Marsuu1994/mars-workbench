/**
 * How long a finished write waits for the page's revalidated props before it
 * carries on anyway. Every write that waits revalidates the page, so this
 * only guards against a response that never lands.
 */
export const FRESH_DATA_TIMEOUT_MS = 5000;

/** How long the user has to be away for the page's data to count as old. */
export const AWAY_LIMIT_MS = 60_000;
