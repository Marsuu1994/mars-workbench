/**
 * Browser commands a component test calls through `commands` from
 * `vitest/browser`, for what `userEvent` can't do:
 * - hold the mouse button down on an element, so a test can read how it looks
 *   while it is pressed (`:active`), or drag it somewhere, then let go;
 * - drag an element with a finger.
 */
import type {BrowserCommand, BrowserCommandContext} from 'vitest/node';

/** How many moves a drag takes: a library that drags follows the moves. */
const DRAG_STEPS = 10;

/** Longer than a finger must rest on a card before it drags it. */
const LONG_PRESS_MS = 300;

/** The centre of the element `selector` matches inside the test's frame. */
const findCentre = async (context: BrowserCommandContext, selector: string) => {
  const box = await context.iframe.locator(selector).boundingBox();
  if (!box) throw new Error(`Nothing to point at: ${selector}`);
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};

/** Presses the mouse button down at the centre of the element `selector`
    matches inside the test's frame, and keeps it down. */
const holdPointer: BrowserCommand<[selector: string]> = async (
  context,
  selector,
) => {
  if (!('iframe' in context)) throw new Error('Needs the Playwright provider');
  const {x, y} = await findCentre(context, selector);
  await context.page.mouse.move(x, y);
  await context.page.mouse.down();
};

/** Moves the mouse to the centre of the element `selector` matches, in steps,
    with its button as it was. */
const movePointer: BrowserCommand<[selector: string]> = async (
  context,
  selector,
) => {
  if (!('iframe' in context)) throw new Error('Needs the Playwright provider');
  const {x, y} = await findCentre(context, selector);
  await context.page.mouse.move(x, y, {steps: DRAG_STEPS});
};

/** Lets go of the mouse button that holdPointer pressed. */
const releasePointer: BrowserCommand<[]> = async context => {
  if (!('page' in context)) throw new Error('Needs the Playwright provider');
  await context.page.mouse.up();
};

/** Drags one element onto another with a finger: rest on it, move, lift. */
const dragWithFinger: BrowserCommand<[from: string, to: string]> = async (
  context,
  from,
  to,
) => {
  if (!('iframe' in context)) throw new Error('Needs the Playwright provider');
  const start = await findCentre(context, from);
  const end = await findCentre(context, to);
  const session = await context.context.newCDPSession(context.page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [start],
  });
  await context.page.waitForTimeout(LONG_PRESS_MS);
  for (let step = 1; step <= DRAG_STEPS; step++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: start.x + ((end.x - start.x) * step) / DRAG_STEPS,
          y: start.y + ((end.y - start.y) * step) / DRAG_STEPS,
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

export const pointerCommands = {
  holdPointer,
  movePointer,
  releasePointer,
  dragWithFinger,
};

declare module 'vitest/browser' {
  interface BrowserCommands {
    holdPointer: (selector: string) => Promise<void>;
    movePointer: (selector: string) => Promise<void>;
    dragWithFinger: (from: string, to: string) => Promise<void>;
    releasePointer: () => Promise<void>;
  }
}
