// Spec: design/specs/auth.md
import {describe, expect, it} from 'vitest';
import {resolveTheme} from './theme';

describe('resolveTheme', () => {
  it('auth:TH-3 keeps a known theme and defaults anything else to Sora dark', () => {
    expect(resolveTheme('p5-dark')).toBe('p5-dark');
    expect(resolveTheme('neon')).toBe('mars-dark');
    expect(resolveTheme(undefined)).toBe('mars-dark');
  });
});
