// Spec: design/specs/auth.md
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {NextRequest} from 'next/server';
import {unstable_doesMiddlewareMatch} from 'next/experimental/testing/server';
import {config, proxy} from './proxy';

const ORIGIN = 'http://localhost:3000';

/** Where a signed-out visitor who opens this address ends up. */
const openSignedOut = async (path: string) => {
  const url = `${ORIGIN}${path}`;
  if (!unstable_doesMiddlewareMatch({config, url})) return path;
  const response = await proxy(new NextRequest(url));
  return response.headers.get('location')?.replace(ORIGIN, '') ?? path;
};

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY', 'publishable');
  return () => vi.unstubAllEnvs();
});

/** Addresses that open as they are, without the sign-in page. */
const expectToOpen = async (paths: string[]) => {
  for (const path of paths) expect(await openSignedOut(path)).toBe(path);
};

describe('A signed-out visitor', () => {
  it('auth:R1 auth:R2-1 gets the sign-in page in place of any other page, and it keeps the address', async () => {
    expect(await openSignedOut('/')).toBe('/auth/login');
    expect(await openSignedOut('/kanban')).toBe('/auth/login?next=%2Fkanban');
    expect(await openSignedOut('/kanban/projects?project=1')).toBe(
      '/auth/login?next=%2Fkanban%2Fprojects%3Fproject%3D1',
    );
    expect(await openSignedOut('/oauth/consent?authorization_id=abc')).toBe(
      '/auth/login?next=%2Foauth%2Fconsent%3Fauthorization_id%3Dabc',
    );
    // Not the Design Console, whose address it starts like
    expect(await openSignedOut('/designs')).toBe('/auth/login?next=%2Fdesigns');
  });

  it('auth:R1-1 opens the sign-in page and the way back from Google', () =>
    expectToOpen(['/auth/login', '/auth/callback?code=abc']));

  it('auth:R1-2 opens the Design Console', () =>
    expectToOpen(['/design', '/design/demo', '/design/scenarios/auth']));

  it('auth:R1-3 loads images, videos and the files that install the app', () =>
    expectToOpen([
      '/icons/icon-192.png',
      '/demos/plan/desktop.mp4',
      '/manifest.json',
      '/manifest-dump.json',
      '/sw.js',
    ]));

  it('auth:R1-4 reaches the MCP endpoint and the page that says where to get a token', () =>
    expectToOpen([
      '/api/mcp',
      '/.well-known/oauth-protected-resource/api/mcp',
    ]));
});
