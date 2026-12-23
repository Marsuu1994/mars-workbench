/**
 * Limits for the app's Postgres connection pool (src/lib/prisma.ts). Every
 * Vercel function instance holds a pool of its own, and production's Supabase
 * pooler admits only so many clients across all of them at once, so each
 * instance keeps few connections and lets idle ones go quickly.
 */

/** The most connections one instance holds; a board render reads four at once. */
export const DB_POOL_MAX_CONNECTIONS = 5;

/** How long a connection may sit unused before the pool closes it. */
export const DB_POOL_IDLE_TIMEOUT_MS = 5_000;

/** How long a query waits for a connection before it fails instead of hanging. */
export const DB_POOL_CONNECTION_TIMEOUT_MS = 10_000;
