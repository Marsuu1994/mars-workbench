/**
 * A drag in small moves, as a hand does it, for what Playwright's own
 * `dragTo` can't do: a drag library starts on the first few moves and follows
 * the rest, and a finger has to hold still before it drags. The component
 * tests' commands (`component/pointerCommands.ts`) and the e2e actions share
 * it.
 */
import type {Locator, Page} from '@playwright/test';

const DRAG_MOVES = 12;
const DRAG_MOVE_MS = 20;

interface Point {
  x: number;
  y: number;
}

/** The centre of an element, on the whole page's axes. */
const findCentre = async (locator: Locator): Promise<Point> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Nothing on screen to drag from or to');
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};

/** The places a straight drag passes, the last one twice over so the page
    sees the pointer rest there. */
const findDragPoints = async (from: Locator, to: Locator) => {
  const start = await findCentre(from);
  const end = await findCentre(to);
  const points = Array.from({length: DRAG_MOVES + 1}, (_, index) => {
    const share = Math.min(1, (index + 1) / DRAG_MOVES);
    return {
      x: start.x + (end.x - start.x) * share,
      y: start.y + (end.y - start.y) * share,
    };
  });
  return {start, points};
};

/** Drags with the mouse from the middle of one element to another's. */
export const dragWithMouse = async (page: Page, from: Locator, to: Locator) => {
  const {start, points} = await findDragPoints(from, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const {x, y} of points) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(DRAG_MOVE_MS);
  }
  await page.mouse.up();
};

/** Drags with a finger, which rests `holdMs` on the element before it moves. */
export const dragWithFinger = async (
  page: Page,
  from: Locator,
  to: Locator,
  holdMs: number,
) => {
  const {start, points} = await findDragPoints(from, to);
  const session = await page.context().newCDPSession(page);
  const touch = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    touchPoints: Point[],
  ) => session.send('Input.dispatchTouchEvent', {type, touchPoints});
  await touch('touchStart', [start]);
  await page.waitForTimeout(holdMs);
  for (const point of points) {
    await touch('touchMove', [point]);
    await page.waitForTimeout(DRAG_MOVE_MS);
  }
  await touch('touchEnd', []);
  await session.detach();
};
