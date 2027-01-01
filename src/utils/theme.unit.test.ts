// Spec: design/specs/auth.md
import {afterEach, describe, expect, it, vi} from 'vitest';
import {resolveTheme} from './theme';

afterEach(() => {
  vi.useRealTimers();
});

describe('resolveTheme', () => {
  it('auth:TH-3 keeps a known theme and defaults anything else to Sora dark', () => {
    expect(resolveTheme('p5-dark')).toBe('p5-dark');
    expect(resolveTheme('neon')).toBe('mars-dark');
    expect(resolveTheme(undefined)).toBe('mars-dark');
  });

  it('auth:TH-3 defaults to Sora dark at every hour of the day', () => {
    vi.useFakeTimers();
    for (let hour = 0; hour < 24; hour++) {
      vi.setSystemTime(new Date(2027, 0, 1, hour));
      expect(resolveTheme(undefined)).toBe('mars-dark');
    }
  });
});
