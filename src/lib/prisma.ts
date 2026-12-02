import {PrismaPg} from '@prisma/adapter-pg';
import {attachDatabasePool} from '@vercel/functions';
import {PrismaClient} from '@/generated/prisma/client';
import pg from 'pg';
import {
  DB_POOL_CONNECTION_TIMEOUT_MS,
  DB_POOL_IDLE_TIMEOUT_MS,
  DB_POOL_MAX_CONNECTIONS,
} from './constants';

const connectionString = process.env.DATABASE_URL!;

const pool = new pg.Pool({
  connectionString,
  max: DB_POOL_MAX_CONNECTIONS,
  idleTimeoutMillis: DB_POOL_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: DB_POOL_CONNECTION_TIMEOUT_MS,
});
// Vercel freezes a function instance between requests, and a frozen instance
// never runs the pool's idle timer: its connections stay open, each one holding
// a slot on the Supabase pooler, until every slot is taken and the next query
// fails. Attaching the pool keeps the instance awake until its idle
// connections have closed. Outside Vercel (local, tests) this does nothing.
attachDatabasePool(pool);
const adapter = new PrismaPg(pool);

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
