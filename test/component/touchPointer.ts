/** What the user points with: a finger, as on a phone or a tablet, or a mouse. */
import {cdp} from 'vitest/browser';

export const setTouchPointer = (isTouch: boolean) =>
  cdp().send('Emulation.setTouchEmulationEnabled', {enabled: isTouch});
