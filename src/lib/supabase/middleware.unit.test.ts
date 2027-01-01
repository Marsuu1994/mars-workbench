// Spec: design/specs/auth.md
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {NextRequest} from 'next/server';
import {updateSession} from './middleware';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const SESSION_COOKIE = 'sb-127-auth-token';
const USER = {id: '7c1f2b4e-8a3d-4f6a-9b2c-1d5e8f7a6b3c'};
const HOUR_SECONDS = 60 * 60;

const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/** A session whose access token expires this many seconds from now. */
const buildSession = (secondsLeft: number) => {
  const expiresAt = Math.floor(Date.now() / 1000) + secondsLeft;
  // HS256 has no public key, so Auth is asked for the user (`/user`)
  const header = encode({alg: 'HS256', typ: 'JWT'});
  const payload = encode({sub: USER.id, exp: expiresAt});
  return {
    access_token: `${header}.${payload}.c2lnbmF0dXJl`,
    refresh_token: 'refresh-token',
    token_type: 'bearer',
    expires_in: HOUR_SECONDS,
    expires_at: expiresAt,
    user: USER,
  };
};

const buildDumpRequest = () =>
  new NextRequest('http://localhost:3000/kanban/dump', {
    headers: {
      cookie: `${SESSION_COOKIE}=base64-${encode(buildSession(-HOUR_SECONDS))}`,
    },
  });

/** Auth answers the first refresh with this error page, then works again. */
const mockAuthFailingOnce = (status: number) => {
  let hasFailed = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL) => {
      if (String(url).includes('/user')) return Response.json(USER);
      if (hasFailed) return Response.json(buildSession(HOUR_SECONDS));
      hasFailed = true;
      return new Response('<!doctype html><title>Error</title>', {status});
    }),
  );
};

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY', 'publishable');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('updateSession with an expired access token', () => {
  for (const status of [500, 503, 520, 525]) {
    it(`auth:R3 keeps the user signed in when Auth answers one refresh with a ${status} error page`, async () => {
      mockAuthFailingOnce(status);

      const response = await updateSession(buildDumpRequest());

      expect(response.headers.get('location')).toBeNull();
      expect(response.cookies.get(SESSION_COOKIE)?.value).toMatch(/^base64-/);
    });
  }
});
