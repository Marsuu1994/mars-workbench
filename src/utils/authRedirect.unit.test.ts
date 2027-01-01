// Spec: design/specs/auth.md
import {describe, expect, it} from 'vitest';
import {
  buildAuthNextCookie,
  buildSignInFailedPath,
  getSafeNextPath,
  withNextParam,
} from './authRedirect';

describe('getSafeNextPath', () => {
  for (const [next, path] of [
    ['/kanban/projects?project=1#top', '/kanban/projects?project=1#top'],
    ['/kanban/../design', '/design'],
  ]) {
    it(`auth:R2-1 keeps an in-app path: ${next}`, () => {
      expect(getSafeNextPath(next)).toBe(path);
    });
  }

  for (const next of [
    null,
    undefined,
    '',
    'kanban',
    'https://evil.example/kanban',
    '//evil.example/kanban',
    '/\\evil.example/kanban',
    '/\t/evil.example/kanban',
    '/\n/evil.example/kanban',
  ]) {
    it(`auth:R2-2 sends ${JSON.stringify(next)} home, never off the site`, () => {
      expect(getSafeNextPath(next)).toBe('/');
    });
  }
});

describe('buildAuthNextCookie', () => {
  it('carries the path to the callback for ten minutes', () => {
    expect(buildAuthNextCookie('/kanban?x=1', true)).toBe(
      'mw-auth-next=%2Fkanban%3Fx%3D1; Path=/auth/callback; Max-Age=600; SameSite=Lax; Secure',
    );
  });

  it('auth:R2-3 expires an earlier cookie for the home page, and skips Secure on http', () => {
    expect(buildAuthNextCookie('/', false)).toBe(
      'mw-auth-next=%2F; Path=/auth/callback; Max-Age=0; SameSite=Lax',
    );
  });
});

describe('withNextParam', () => {
  it('adds next unless it is the home page', () => {
    expect(withNextParam('/auth/login', '/kanban?x=1')).toBe(
      '/auth/login?next=%2Fkanban%3Fx%3D1',
    );
    expect(withNextParam('/auth/login', '/')).toBe('/auth/login');
  });
});

describe('buildSignInFailedPath', () => {
  it('auth:ST-2 says the sign-in failed, and adds next unless it is the home page', () => {
    expect(buildSignInFailedPath('/kanban/dump')).toBe(
      '/auth/login?signInFailed=1&next=%2Fkanban%2Fdump',
    );
    expect(buildSignInFailedPath('/')).toBe('/auth/login?signInFailed=1');
  });
});
