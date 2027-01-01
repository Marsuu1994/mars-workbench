// Spec: design/specs/auth.md
import {describe, expect, it, vi} from 'vitest';
import {updateThemeAction} from './settingsActions';

const {setCookie} = vi.hoisted(() => ({setCookie: vi.fn()}));
vi.mock('next/headers', () => ({cookies: async () => ({set: setCookie})}));

const YEAR_SECONDS = 60 * 60 * 24 * 365;

describe('updateThemeAction', () => {
  it('auth:TH-2 saves the theme in the browser for a year, for every page', async () => {
    await updateThemeAction('p5-dark');
    expect(setCookie).toHaveBeenCalledExactlyOnceWith(
      'mw-theme',
      'p5-dark',
      expect.objectContaining({path: '/', maxAge: YEAR_SECONDS}),
    );
  });
});
