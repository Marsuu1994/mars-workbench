/** Chromium's reduced-motion setting, as the user's system would set it. */
import {cdp} from 'vitest/browser';

export const setReducedMotion = (isReduced: boolean) =>
  cdp().send('Emulation.setEmulatedMedia', {
    features: [
      {name: 'prefers-reduced-motion', value: isReduced ? 'reduce' : ''},
    ],
  });
