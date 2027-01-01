/**
 * A drag with a finger, for the component tests' browser commands and the e2e
 * tests alike: Playwright's touchscreen only taps, so the touches go through
 * the browser's devtools protocol.
 */
import type {Page} from '@playwright/test';

interface Point {
  x: number;
  y: number;
}

/** How many moves a drag takes: a library that drags follows the moves. */
export const DRAG_STEPS = 10;

/** Longer than a finger must rest on a card before it drags it. */
const LONG_PRESS_MS = 300;

/** Rests a finger at `start`, moves it to `end` and lifts it. */
export const dragWithFinger = async (page: Page, start: Point, end: Point) => {
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [start],
  });
  await page.waitForTimeout(LONG_PRESS_MS);
  for (let step = 1; step <= DRAG_STEPS; step++) {
    const share = step / DRAG_STEPS;
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: start.x + (end.x - start.x) * share,
          y: start.y + (end.y - start.y) * share,
        },
      ],
    });
  }
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await session.detach();
};
