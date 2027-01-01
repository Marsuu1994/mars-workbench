/**
 * The priority matrix's controls, at either width: where desktop and mobile
 * differ (design/specs/priorities.md › Actions), the helper takes `isMobile`
 * so a test is written once and runs in both projects.
 */
import type {Locator, Page} from '@playwright/test';
import {expect, waitForServerAction} from '../fixtures';

const PRIORITIES_PATH = '/kanban/priorities';

/** The quadrants, by the full name the add form and the toast give them. */
type QuadrantName = 'Do First' | 'Schedule' | 'Squeeze In' | 'Maybe Later';

const QUADRANT_ID: Record<QuadrantName, string> = {
  'Do First': 'DO_FIRST',
  Schedule: 'SCHEDULE',
  'Squeeze In': 'SQUEEZE_IN',
  'Maybe Later': 'MAYBE_LATER',
};

/** How many moves a drag takes: the drag library follows the moves. */
const DRAG_STEPS = 10;

/** Longer than a finger must rest on a card before it drags it. */
const LONG_PRESS_MS = 300;

/** A one-off's card on the matrix by its title. */
export const findMatrixCard = (page: Page, title: string) =>
  page.getByRole('button', {name: new RegExp(title)});

/** A quadrant's list of cards. */
export const findQuadrant = (page: Page, quadrant: QuadrantName) =>
  page.locator(`[data-rfd-droppable-id="${QUADRANT_ID[quadrant]}"]`);

/** A quadrant's cards, top to bottom. */
export const findQuadrantCards = (page: Page, quadrant: QuadrantName) =>
  findQuadrant(page, quadrant).locator('[data-rfd-draggable-id]');

/** The choices a card opens: the popover on desktop, the sheet on a phone. */
export const openMoveTo = async (
  page: Page,
  isMobile: boolean,
  title: string,
) => {
  const card = findMatrixCard(page, title);
  if (isMobile) {
    await card.click();
    await expect(page.getByRole('dialog')).toBeVisible();
  } else {
    await card.hover();
    await card.getByRole('button', {name: 'Move task'}).click();
  }
  await expect(page.getByText('Move to', {exact: true})).toBeVisible();
};

/** A row of the open choices. */
export const findMoveToRow = (page: Page, name: 'Todo' | 'Done') =>
  page.getByRole('button', {name, exact: true});

/** Opens a card's choices, presses one and waits for the save. */
export const moveTo = async (
  page: Page,
  isMobile: boolean,
  title: string,
  row: 'Todo' | 'Done',
) => {
  await openMoveTo(page, isMobile, title);
  const saved = waitForServerAction(page, PRIORITIES_PATH);
  await findMoveToRow(page, row).click();
  await saved;
};

/** Presses Undo in the toast and waits for the save. */
export const undoDone = async (page: Page) => {
  const saved = waitForServerAction(page, PRIORITIES_PATH);
  await page.getByRole('button', {name: 'Undo', exact: true}).click();
  await saved;
};

/**
 * Adds a one-off to a quadrant: from the quadrant's Add on desktop, from the
 * title bar's + and the form's picker on a phone.
 */
export const addOneOff = async (
  page: Page,
  isMobile: boolean,
  title: string,
  quadrant: QuadrantName,
) => {
  const form = page.getByRole('dialog');
  if (isMobile) {
    await page.getByTitle('Add priority task').click();
    await form.getByRole('button', {name: quadrant, exact: true}).click();
  } else {
    await findQuadrant(page, quadrant)
      .getByRole('button', {name: 'Add', exact: true})
      .click();
  }
  await form.getByPlaceholder('e.g. File tax report').fill(title);
  await form.getByRole('button', {name: 'Add to matrix'}).click();
  await expect(form).toBeHidden();
};

const findCentre = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Nothing to drag, or nowhere to drop it');
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};

/** Drags a card onto a quadrant, with the mouse or a finger, and waits for the save. */
export const dragToQuadrant = async (
  page: Page,
  isMobile: boolean,
  title: string,
  quadrant: QuadrantName,
) => {
  const start = await findCentre(findMatrixCard(page, title));
  const end = await findCentre(findQuadrant(page, quadrant));
  const saved = waitForServerAction(page, PRIORITIES_PATH);
  if (isMobile) {
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [start],
    });
    await page.waitForTimeout(LONG_PRESS_MS);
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
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, {steps: DRAG_STEPS});
    await page.mouse.up();
  }
  await saved;
};
