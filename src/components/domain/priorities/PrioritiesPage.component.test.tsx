// Spec: design/specs/priorities.md
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {commands, page, userEvent, type Locator} from 'vitest/browser';
import {
  completeTaskAction,
  trackTaskAction,
  undoCompleteTaskAction,
  updateTaskQuadrantAction,
} from '@/actions/matrixActions';
import {createAdhocTaskAction} from '@/actions/taskActions';
import {
  MATRIX_TASKS,
  POPOVER_TASK_ID,
  SCENARIO_ACTIVE_PLAN,
  SCENARIO_TODAY,
  TRACKED_POPOVER_TASK_ID,
  matrixCard,
} from '@/app/design/scenarios/priorities/fixtures';
import type {TaskItem} from '@/lib/db/tasks';
import type {MatrixActivePlan} from '@/types/priorities';
import {PriorityQuadrant, TaskSize, TaskStatus} from '@/utils/enums';
import {toPrioritiesPageProps} from '@/utils/oneOffUtils';
import {renderPage} from '../../../../test/component/renderPage';
import {PrioritiesPage} from './PrioritiesPage';

vi.mock('@/actions/matrixActions', () => ({
  updateTaskQuadrantAction: vi.fn(),
  trackTaskAction: vi.fn(),
  completeTaskAction: vi.fn(),
  undoCompleteTaskAction: vi.fn(),
}));
vi.mock('@/actions/taskActions', () => ({createAdhocTaskAction: vi.fn()}));
vi.mock('@/actions/templateActions', () => ({
  createTaskTemplateAction: vi.fn(),
  updateTaskTemplateAction: vi.fn(),
}));

// ─── The matrix ────────────────────────────────────────────────────────────

const {DO_FIRST, SCHEDULE, SQUEEZE_IN, MAYBE_LATER} = PriorityQuadrant;
/** As the spec places them: the top row, then the bottom one (MX-2). */
const QUADRANTS = [DO_FIRST, SCHEDULE, SQUEEZE_IN, MAYBE_LATER];

/**
 * The Design Console's matrix, in the order the server sends it. Tracked:
 * Shop birthday gift and File tax report.
 */
const TITLES = {
  [DO_FIRST]: ['Shop birthday gift', 'Call dentist'],
  [SCHEDULE]: ['File tax report', 'Find gym coach', 'Learn Python basics'],
  [SQUEEZE_IN]: ['Reply to landlord'],
  [MAYBE_LATER]: ['Explore new recipe', 'Try pottery class'],
};

const findTask = (title: string) => {
  const task = MATRIX_TASKS.find(candidate => candidate.title === title);
  if (!task) throw new Error(`No ${title} in the fixture`);
  return task;
};

/** Untracked, size M (3 points), second in Schedule. */
const GYM = findTask('Find gym coach');
/** Untracked, size S (2 points), last in Do First. */
const DENTIST = findTask('Call dentist');
/** Tracked, first in Do First. */
const GIFT = findTask('Shop birthday gift');

const patchTask = (taskId: string, patch: Partial<TaskItem>) =>
  MATRIX_TASKS.map(task => (task.id === taskId ? {...task, ...patch} : task));

const withoutTask = (taskId: string) =>
  MATRIX_TASKS.filter(({id}) => id !== taskId);

/** The page in a frame as tall as the window: it fills its parent's height,
    as AppShell's <main> does. */
const matrixPage = (
  tasks: TaskItem[] = MATRIX_TASKS,
  activePlan: MatrixActivePlan | null = SCENARIO_ACTIVE_PLAN,
) => (
  <div className="h-dvh">
    <PrioritiesPage
      {...toPrioritiesPageProps({tasks, activePlan}, SCENARIO_TODAY)}
    />
  </div>
);

// ─── The window ────────────────────────────────────────────────────────────

const DESKTOP_VIEWPORT = {width: 1280, height: 800};
const MOBILE_VIEWPORT = {width: 390, height: 844};
const WIDTHS = [
  {width: 'desktop', viewport: DESKTOP_VIEWPORT},
  {width: 'mobile', viewport: MOBILE_VIEWPORT},
];

const setViewport = ({width, height}: typeof DESKTOP_VIEWPORT) =>
  page.viewport(width, height);

const useMobileWidth = () => setViewport(MOBILE_VIEWPORT);

/** The phone's tab bar, which the page is above: 4rem. */
const TAB_BAR_PX = 64;

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await setViewport(DESKTOP_VIEWPORT);
});

// ─── Reading the page ──────────────────────────────────────────────────────

const getElement = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Nothing at ${selector}`);
  return element;
};

const quadrantList = (quadrant: PriorityQuadrant) =>
  `[data-rfd-droppable-id="${quadrant}"]`;

/** A quadrant: its header over its list of cards. */
const getQuadrant = (quadrant: PriorityQuadrant) =>
  getElement(quadrantList(quadrant)).parentElement!;

/** The text an element shows, with its line breaks and runs of space as one. */
const readText = (element: HTMLElement) =>
  element.innerText.replace(/\s+/g, ' ').trim();

/** The same, whatever case the theme draws it in. */
const readLowerText = (element: HTMLElement) => readText(element).toLowerCase();

const readHeader = (quadrant: PriorityQuadrant) =>
  readLowerText(getQuadrant(quadrant).firstElementChild as HTMLElement);

const findCard = (taskId: string) =>
  document.querySelector<HTMLElement>(matrixCard(taskId));

const getCard = (taskId: string) => getElement(matrixCard(taskId));

const readCard = (taskId: string) => readText(getCard(taskId));

/** The titles of a quadrant's cards, top to bottom. */
const readTitles = (quadrant: PriorityQuadrant) =>
  [
    ...getElement(quadrantList(quadrant)).querySelectorAll<HTMLElement>(
      '[data-rfd-draggable-id]',
    ),
  ].map(
    card =>
      MATRIX_TASKS.find(({id}) => id === card.dataset.rfdDraggableId)?.title ??
      readText(card),
  );

const readMatrix = () =>
  Object.fromEntries(
    QUADRANTS.map(quadrant => [quadrant, readTitles(quadrant)]),
  );

/** How opaque a card's title is drawn, its parents' opacity included. */
const readTitleOpacity = (task: TaskItem) => {
  let element: Element | null = [
    ...getCard(task.id).querySelectorAll('span'),
  ].find(({textContent}) => textContent === task.title)!;
  let opacity = 1;
  while (element) {
    opacity *= Number(getComputedStyle(element).opacity);
    element = element.parentElement;
  }
  return opacity;
};

/** Whether the page shows it right now, without waiting for it to. */
const isShown = (locator: Locator) =>
  locator.elements().some(element => element.checkVisibility());

const boxOf = (locator: Locator) => locator.element().getBoundingClientRect();

// ─── Acting on the page ────────────────────────────────────────────────────

/** The choices' title and rows, in the popover or the sheet. */
const moveToTitle = page.getByText('Move to', {exact: true});
const todoRow = page.getByRole('button', {name: 'Todo', exact: true});
const doneRow = page.getByRole('button', {name: 'Done', exact: true});
const noPlanNote = page.getByText('No active plan yet', {exact: true});

/** Presses a card's → as a mouse does: point at the card, then click. */
const pressSend = async (taskId: string) => {
  const card = page.elementLocator(getCard(taskId));
  await card.hover();
  await card.getByRole('button', {name: 'Move task'}).click();
};

/** Opens a card's choices: its → on desktop, the card itself on a phone. */
const openMoveTo = async (taskId: string) => {
  if (window.innerWidth === DESKTOP_VIEWPORT.width) {
    await pressSend(taskId);
  } else {
    await page.elementLocator(getCard(taskId)).click();
  }
  await expect.element(moveToTitle).toBeVisible();
};

const markDone = async (taskId: string) => {
  await openMoveTo(taskId);
  await doneRow.click();
};

/** Drags a card with the mouse and drops it on an element. */
const dragCard = async (taskId: string, target: string) => {
  await commands.holdPointer(matrixCard(taskId));
  await commands.movePointer(target);
  await commands.releasePointer();
};

/** A card's drop is over: the library has put its dragged copy away. */
const waitForDrop = () =>
  expect
    .poll(() =>
      [...document.querySelectorAll('[data-rfd-draggable-id]')].some(
        card => getComputedStyle(card).position === 'fixed',
      ),
    )
    .toBe(false);

/** How long a test gives React to change the page before checking it hasn't. */
const SETTLE_MS = 200;
const waitToSettle = () =>
  new Promise(resolve => setTimeout(resolve, SETTLE_MS));

type Answer =
  {data: TaskItem} | {error: {formErrors: string[]; fieldErrors: object}};

/** A server action that answers when the test says so. */
const holdAnswer = (action: (...args: never[]) => Promise<unknown>) => {
  const {promise, resolve} = Promise.withResolvers<Answer>();
  vi.mocked(action).mockReturnValueOnce(promise);
  return {
    save: () => resolve({data: GYM}),
    refuse: () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      resolve({error: {formErrors: ['Refused'], fieldErrors: {}}});
    },
  };
};

// ─── Toasts ────────────────────────────────────────────────────────────────

const toast = page.getByRole('status');
const undoButton = page.getByRole('button', {name: 'Undo', exact: true});

/** What the toast reads, its button included; null while none shows. */
const readToast = () => {
  const [element] = toast.elements();
  return element ? readText(element as HTMLElement) : null;
};

/** The toast's clock: the animation whose end closes the toast. */
const getToastClock = () => {
  const clock = toast
    .element()
    .getAnimations({subtree: true})
    .find(
      animation =>
        animation instanceof CSSAnimation &&
        animation.animationName === 'fx-countdown',
    );
  if (!clock) throw new Error('The toast has no clock');
  return clock;
};

// ─── The page at rest ──────────────────────────────────────────────────────

describe('title bar and hint bar', () => {
  it('priorities:BAR-1 priorities:BAR-1-1 priorities:HINT-1 priorities:HINT-1-1 priorities:ST-1 desktop: the name, the two counts and how to use the page', async () => {
    await renderPage(matrixPage());
    expect(isShown(page.getByText('My Priorities'))).toBe(true);
    expect(isShown(page.getByText(/not tied to your weekly plan/))).toBe(true);
    const text = readText(document.body);
    expect(text).toContain('8 total · 2 tracking this week');
    expect(text).toContain(
      'Drag between quadrants to reprioritize · click → to move a task',
    );
    expect(text).not.toContain('No active plan');
    expect(isShown(page.getByTitle('Add priority task'))).toBe(false);
  });

  it('priorities:BAR-1 priorities:BAR-1-2 priorities:HINT-1 priorities:HINT-1-2 mobile: the name, the two counts and +, with no hint bar', async () => {
    await useMobileWidth();
    await renderPage(matrixPage());
    expect(isShown(page.getByText('My Priorities'))).toBe(true);
    expect(isShown(page.getByTitle('Add priority task'))).toBe(true);
    const text = readText(document.body);
    expect(text).toContain('8 total · 2 this week');
    expect(text).not.toContain('tracking this week');
    expect(text).not.toContain('not tied to your weekly plan');
    expect(text).not.toContain('Drag between quadrants');
    expect(text).not.toContain('No active plan');
  });

  describe.each(WIDTHS)('$width', ({viewport}) => {
    it('priorities:HINT-2 priorities:A9 priorities:ST-2 with no plan, the hint bar warns and links to Create Plan', async () => {
      await setViewport(viewport);
      await renderPage(matrixPage(MATRIX_TASKS, null));
      expect(readText(document.body)).toContain(
        'No active plan — Create Plan to track tasks this week · you can still mark tasks done',
      );
      const createPlan = page.getByRole('link', {name: 'Create Plan'});
      expect(isShown(createPlan)).toBe(true);
      expect(createPlan.element().getAttribute('href')).toBe(
        '/kanban/plans/new',
      );
      expect(readText(document.body)).not.toContain('Drag between quadrants');
    });
  });
});

describe('matrix', () => {
  /** An axis label, as the page draws it: its box's centre. */
  const centreOfText = (text: string) => {
    const {left, top, width, height} = boxOf(
      page.getByText(text, {exact: true}).last(),
    );
    return {x: left + width / 2, y: top + height / 2};
  };
  const isBetween = (value: number, start: number, end: number) =>
    value > start && value < end;

  describe.each(WIDTHS)('$width', ({viewport}) => {
    it('priorities:MX-1 priorities:MX-2 priorities:MX-4 the one-offs in four quadrants, two by two, with the axes named', async () => {
      await setViewport(viewport);
      await renderPage(matrixPage());
      expect(readMatrix()).toEqual(TITLES);

      const [doFirst, schedule, squeezeIn, maybeLater] = QUADRANTS.map(
        quadrant => getQuadrant(quadrant).getBoundingClientRect(),
      );
      expect(schedule.left).toBeGreaterThanOrEqual(doFirst.right);
      expect(schedule.top).toBe(doFirst.top);
      expect(squeezeIn.top).toBeGreaterThanOrEqual(doFirst.bottom);
      expect(squeezeIn.left).toBe(doFirst.left);
      expect(maybeLater.left).toBe(schedule.left);
      expect(maybeLater.top).toBe(squeezeIn.top);

      const important = centreOfText('Important');
      const notImportant = centreOfText('Not Important');
      const urgent = centreOfText('Urgent');
      const notUrgent = centreOfText('Not Urgent');
      expect(important.x).toBeLessThan(doFirst.left);
      expect(isBetween(important.y, doFirst.top, doFirst.bottom)).toBe(true);
      expect(notImportant.x).toBeLessThan(doFirst.left);
      expect(isBetween(notImportant.y, squeezeIn.top, squeezeIn.bottom)).toBe(
        true,
      );
      expect(urgent.y).toBeGreaterThan(squeezeIn.bottom);
      expect(isBetween(urgent.x, doFirst.left, doFirst.right)).toBe(true);
      expect(notUrgent.y).toBeGreaterThan(squeezeIn.bottom);
      expect(isBetween(notUrgent.x, schedule.left, schedule.right)).toBe(true);
    });
  });

  it('priorities:MX-3 priorities:MX-3-1 priorities:MX-5 priorities:MX-5-1 desktop: each header has the full name, what it means and its count, and each quadrant its Add', async () => {
    await renderPage(matrixPage());
    expect(QUADRANTS.map(readHeader)).toEqual([
      'do first — urgent & important 2',
      'schedule — important 3',
      'squeeze in — urgent 1',
      'maybe later 2',
    ]);
    for (const quadrant of QUADRANTS) {
      const add = page
        .elementLocator(getQuadrant(quadrant))
        .getByRole('button', {name: 'Add', exact: true});
      expect(isShown(add)).toBe(true);
      const cards = getQuadrant(quadrant).querySelectorAll(
        '[data-rfd-draggable-id]',
      );
      expect(boxOf(add).top).toBeGreaterThan(
        cards[cards.length - 1].getBoundingClientRect().bottom,
      );
    }
  });

  it('priorities:MX-3 priorities:MX-3-2 priorities:MX-5 priorities:MX-5-2 mobile: each header has a short name and its count, and no quadrant has an Add', async () => {
    await useMobileWidth();
    await renderPage(matrixPage());
    expect(QUADRANTS.map(readHeader)).toEqual([
      'do first 2',
      'schedule 3',
      'squeeze 1',
      'later 2',
    ]);
    expect(
      page.getByRole('button', {name: 'Add', exact: true}).elements(),
    ).toEqual([]);
  });
});

describe('cards', () => {
  it('priorities:CARD-1 priorities:CARD-1-1 priorities:CARD-2 priorities:CARD-2-1 desktop: title, description, size and points; a tracked card is dimmed, with This Week in their place', async () => {
    await renderPage(matrixPage());
    await page.getByText('My Priorities').hover();
    expect(readCard(GYM.id)).toBe(
      'Find gym coach Ask for trial sessions M · 3',
    );
    expect(readLowerText(getCard(GIFT.id))).toBe(
      'shop birthday gift for mom — this saturday this week',
    );
    expect(readTitleOpacity(GYM)).toBe(1);
    expect(readTitleOpacity(GIFT)).toBeLessThan(0.7);

    for (const {id} of [GYM, GIFT]) {
      const card = page.elementLocator(getCard(id));
      const send = card.getByRole('button', {
        name: 'Move task',
        includeHidden: true,
      });
      await expect.element(send).not.toBeVisible();
      await card.hover();
      await expect.element(send).toBeVisible();
    }
  });

  it('priorities:CARD-1-1 desktop: a long description stays on one line', async () => {
    const readHeights = () =>
      [GYM, DENTIST].map(({id}) => getCard(id).getBoundingClientRect().height);
    await renderPage(
      matrixPage(
        patchTask(GYM.id, {description: 'Ask for trial sessions. '.repeat(20)}),
      ),
    );
    const [longHeight, shortHeight] = readHeights();
    expect(longHeight).toBe(shortHeight);
  });

  it('priorities:CARD-1 priorities:CARD-1-2 priorities:CARD-2 priorities:CARD-2-2 mobile: title and size alone; a tracked card is dimmed, with ★ in place of the size', async () => {
    await useMobileWidth();
    await renderPage(matrixPage());
    expect(readCard(GYM.id)).toBe('Find gym coach M');
    expect(readCard(GIFT.id)).toBe('Shop birthday gift ★');
    expect(readTitleOpacity(GYM)).toBe(1);
    expect(readTitleOpacity(GIFT)).toBeLessThan(0.7);
    await page.elementLocator(getCard(GYM.id)).hover();
    expect(page.getByRole('button', {name: 'Move task'}).elements()).toEqual(
      [],
    );
  });

  describe.each(WIDTHS)('$width', ({viewport}) => {
    it("priorities:CARD-3 priorities:MX-1 a one-off still on last week's plan looks like one on no week", async () => {
      await setViewport(viewport);
      const {rerender} = await renderPage(matrixPage(MATRIX_TASKS, null));
      await page.getByText('My Priorities').hover();
      const onNoWeek = readCard(GYM.id);

      await rerender(
        matrixPage(
          patchTask(GYM.id, {planId: 'last-week', status: TaskStatus.TODO}),
          null,
        ),
      );
      await waitToSettle();
      expect(readCard(GYM.id)).toBe(onNoWeek);
      expect(readTitleOpacity(GYM)).toBe(1);
    });
  });
});

// ─── Move to ───────────────────────────────────────────────────────────────

/** More cards than a quadrant can show, so its last one sits at its bottom. */
const CARDS_PER_QUADRANT = 12;
const cardId = (quadrant: PriorityQuadrant, index: number) =>
  `${quadrant}-${index}`;
const FULL_MATRIX = QUADRANTS.flatMap(quadrant =>
  Array.from({length: CARDS_PER_QUADRANT}, (_, index) => ({
    ...GYM,
    id: cardId(quadrant, index),
    title: `One-off ${index + 1}`,
    quadrant,
  })),
);

/** How far the popover's nearest line may be from its card. */
const BESIDE_PX = 24;

describe('Move to', () => {
  describe.each(QUADRANTS)('%s', quadrant => {
    it("priorities:MOVE-1 priorities:MOVE-1-1 priorities:A2 desktop: fully on screen, beside its card, for a quadrant's last card", async () => {
      await renderPage(matrixPage(FULL_MATRIX));
      const id = cardId(quadrant, CARDS_PER_QUADRANT - 1);
      getCard(id).scrollIntoView({block: 'nearest'});
      await openMoveTo(id);
      const card = getCard(id).getBoundingClientRect();
      await expect.element(moveToTitle).toBeInViewport({ratio: 1});
      await expect.element(doneRow).toBeInViewport({ratio: 1});

      const gapBelow = boxOf(moveToTitle).top - card.bottom;
      const gapAbove = card.top - boxOf(doneRow).bottom;
      const gap = Math.max(gapBelow, gapAbove);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(BESIDE_PX);
    });
  });

  it('priorities:MOVE-1-1 desktop: opens below a card that has room under it', async () => {
    await renderPage(matrixPage(FULL_MATRIX));
    const id = cardId(DO_FIRST, 0);
    await openMoveTo(id);
    expect(boxOf(moveToTitle).top).toBeGreaterThan(
      getCard(id).getBoundingClientRect().bottom,
    );
  });

  it("priorities:MOVE-1 priorities:MOVE-1-2 priorities:A2 mobile: in a sheet at the bottom, under the one-off's title, description, size and points", async () => {
    await useMobileWidth();
    await renderPage(matrixPage());
    await page.elementLocator(getCard(DENTIST.id)).click();
    const sheet = page.getByRole('dialog');
    await expect.element(sheet).toBeVisible();
    const box = sheet.element().firstElementChild as HTMLElement;
    expect(readLowerText(box)).toBe(
      'call dentist annual checkup is overdue · s · 2 pts move to todo done',
    );
    await expect
      .poll(() => Math.round(box.getBoundingClientRect().bottom))
      .toBe(MOBILE_VIEWPORT.height);
  });

  describe.each(WIDTHS)('$width', ({viewport}) => {
    it('priorities:MOVE-2 priorities:MOVE-3 priorities:R2 priorities:R6 Todo then Done, and Done alone on a tracked card', async () => {
      await setViewport(viewport);
      const {unmount} = await renderPage(matrixPage());
      await openMoveTo(POPOVER_TASK_ID);
      await expect.element(todoRow).toBeEnabled();
      await expect.element(doneRow).toBeEnabled();
      expect(boxOf(todoRow).bottom).toBeLessThan(boxOf(doneRow).top);
      expect(noPlanNote.elements()).toEqual([]);
      await unmount();

      await renderPage(matrixPage());
      await openMoveTo(TRACKED_POPOVER_TASK_ID);
      await expect.element(doneRow).toBeEnabled();
      // Under "Move to", Done is the only button
      const choices = moveToTitle.element().parentElement!;
      expect([...choices.querySelectorAll('button')].map(readText)).toEqual([
        'Done',
      ]);
    });
  });

  describe.each(WIDTHS)('$width', ({viewport}) => {
    it('priorities:MOVE-4 priorities:R1 priorities:ST-2 with no plan, Todo is disabled under a note and Done is not', async () => {
      await setViewport(viewport);
      await renderPage(matrixPage(MATRIX_TASKS, null));
      await openMoveTo(GYM.id);
      await expect.element(todoRow).toBeDisabled();
      await expect.element(doneRow).toBeEnabled();
      await expect.element(noPlanNote).toBeVisible();
      expect(boxOf(noPlanNote).bottom).toBeLessThanOrEqual(boxOf(todoRow).top);
    });
  });

  it('priorities:A3 desktop: a press outside, or on the → again, closes it and changes nothing', async () => {
    await renderPage(matrixPage());
    await openMoveTo(GYM.id);
    await userEvent.click(document.body, {position: {x: 600, y: 20}});
    await expect.element(moveToTitle).not.toBeInTheDocument();

    await openMoveTo(GYM.id);
    // The press lands on the → whatever layer is drawn over it
    const {left, top} = page
      .elementLocator(getCard(GYM.id))
      .getByRole('button', {name: 'Move task'})
      .element()
      .getBoundingClientRect();
    await userEvent.click(document.body, {position: {x: left + 8, y: top + 8}});
    await expect.element(moveToTitle).not.toBeInTheDocument();

    expect(trackTaskAction).not.toHaveBeenCalled();
    expect(completeTaskAction).not.toHaveBeenCalled();
    expect(readMatrix()).toEqual(TITLES);
  });

  it('priorities:A3 mobile: a press outside the sheet closes it and changes nothing', async () => {
    await useMobileWidth();
    await renderPage(matrixPage());
    await openMoveTo(GYM.id);
    await page.getByRole('dialog').click({position: {x: 190, y: 40}});
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    expect(trackTaskAction).not.toHaveBeenCalled();
    expect(completeTaskAction).not.toHaveBeenCalled();
    expect(readMatrix()).toEqual(TITLES);
  });
});

// ─── Reprioritize ──────────────────────────────────────────────────────────

describe('reprioritizing', () => {
  it('priorities:A1 priorities:MV-1 priorities:MV-6 priorities:MV-7 desktop: a dropped card takes its place by creation before the server answers, and goes back when refused', async () => {
    const answer = holdAnswer(updateTaskQuadrantAction);
    await renderPage(matrixPage());
    // Dropped on Schedule's last card, but created before all of Schedule's
    await dragCard(DENTIST.id, matrixCard(findTask('Learn Python basics').id));

    await expect.poll(readMatrix).toEqual({
      ...TITLES,
      [DO_FIRST]: ['Shop birthday gift'],
      [SCHEDULE]: ['Call dentist', ...TITLES[SCHEDULE]],
    });
    expect(readHeader(DO_FIRST)).toMatch(/ 1$/);
    expect(readHeader(SCHEDULE)).toMatch(/ 4$/);
    expect(vi.mocked(updateTaskQuadrantAction).mock.calls).toEqual([
      [DENTIST.id, {quadrant: SCHEDULE}],
    ]);

    answer.refuse();
    await expect.poll(readMatrix).toEqual(TITLES);
    expect(readHeader(DO_FIRST)).toMatch(/ 2$/);
    expect(readHeader(SCHEDULE)).toMatch(/ 3$/);
  });

  it('priorities:A1 priorities:MV-1 mobile: a tracked card dragged with a finger changes quadrant and stays tracked', async () => {
    const answer = holdAnswer(updateTaskQuadrantAction);
    await useMobileWidth();
    const {rerender} = await renderPage(matrixPage());
    await commands.dragOntoWithFinger(
      matrixCard(GIFT.id),
      matrixCard(findTask('Try pottery class').id),
    );
    await expect
      .poll(() => readTitles(MAYBE_LATER))
      .toEqual(['Shop birthday gift', ...TITLES[MAYBE_LATER]]);
    expect(readCard(GIFT.id)).toBe('Shop birthday gift ★');
    expect(vi.mocked(updateTaskQuadrantAction).mock.calls).toEqual([
      [GIFT.id, {quadrant: MAYBE_LATER}],
    ]);
    await rerender(matrixPage(patchTask(GIFT.id, {quadrant: MAYBE_LATER})));
    answer.save();
  });

  it('priorities:MV-1 priorities:MX-6 a card dropped back in its own quadrant changes nothing; over another, that quadrant alone says what the drop means', async () => {
    await renderPage(matrixPage());
    const readDropHints = () =>
      QUADRANTS.map(
        quadrant =>
          [...getQuadrant(quadrant).querySelectorAll('div')].find(
            element =>
              element.checkVisibility() &&
              element.textContent.startsWith('Drop here'),
          )?.textContent ?? null,
      );
    expect(readDropHints()).toEqual([null, null, null, null]);

    await commands.holdPointer(matrixCard(GYM.id));
    for (const [index, hint] of [
      'Drop here — mark Urgent & Important',
      'Drop here — mark Important',
      'Drop here — mark Urgent',
      'Drop here — mark Maybe Later',
    ].entries()) {
      await commands.movePointer(quadrantList(QUADRANTS[index]));
      await expect
        .poll(readDropHints)
        .toEqual(QUADRANTS.map((_, at) => (at === index ? hint : null)));
    }

    await commands.movePointer(quadrantList(SCHEDULE));
    await expect.poll(() => readDropHints()[1]).not.toBeNull();
    await commands.releasePointer();
    await waitForDrop();
    await waitToSettle();
    expect(readDropHints()).toEqual([null, null, null, null]);
    expect(readMatrix()).toEqual(TITLES);
    expect(updateTaskQuadrantAction).not.toHaveBeenCalled();
  });
});

// ─── Track ─────────────────────────────────────────────────────────────────

describe('tracking', () => {
  describe.each(WIDTHS)('$width', ({viewport, width}) => {
    it('priorities:A4 priorities:MV-2 priorities:MV-6 priorities:MV-7 the card is tracked in place before the server answers, and goes back when refused', async () => {
      await setViewport(viewport);
      const answer = holdAnswer(trackTaskAction);
      await renderPage(matrixPage());
      const isMobile = width === 'mobile';
      const tracking = isMobile ? 'this week' : 'tracking this week';
      const tag = isMobile ? '★' : 'This Week';

      await openMoveTo(GYM.id);
      await todoRow.click();
      await expect.element(moveToTitle).not.toBeInTheDocument();
      expect(readText(document.body)).toContain(`8 total · 3 ${tracking}`);
      expect(readLowerText(getCard(GYM.id))).toContain(tag.toLowerCase());
      await expect.poll(() => readTitleOpacity(GYM)).toBeLessThan(0.7);
      expect(readMatrix()).toEqual(TITLES);
      expect(vi.mocked(trackTaskAction).mock.calls).toEqual([
        [GYM.id, {status: TaskStatus.TODO}],
      ]);

      answer.refuse();
      await expect
        .poll(() => readText(document.body))
        .toContain(`8 total · 2 ${tracking}`);
      await expect.poll(() => readTitleOpacity(GYM)).toBe(1);
      expect(readLowerText(getCard(GYM.id))).not.toContain(tag.toLowerCase());
    });
  });
});

// ─── Done and Undo ─────────────────────────────────────────────────────────

describe('marking done', () => {
  describe.each(WIDTHS)('$width', ({viewport}) => {
    it('priorities:A5 priorities:MV-6 priorities:MV-7 priorities:TOAST-2 priorities:TOAST-2-1 the card leaves and the toast shows before the server answers; a refusal puts the card back and takes the toast away', async () => {
      await setViewport(viewport);
      const answer = holdAnswer(completeTaskAction);
      await renderPage(matrixPage());
      await markDone(GYM.id);

      await expect.poll(readToast).toBe('Marked done · +3 pts this week Undo');
      await expect.element(moveToTitle).not.toBeInTheDocument();
      expect(readMatrix()).toEqual({
        ...TITLES,
        [SCHEDULE]: ['File tax report', 'Learn Python basics'],
      });
      expect(readText(document.body)).toContain('7 total · 2');
      expect(readHeader(SCHEDULE)).toMatch(/ 2$/);
      expect(vi.mocked(completeTaskAction).mock.calls).toEqual([[GYM.id]]);

      // Held, so only the refusal can take the toast away
      getToastClock().pause();

      answer.refuse();
      await expect.poll(readMatrix).toEqual(TITLES);
      await expect.element(toast).not.toBeInTheDocument();
      expect(readText(document.body)).toContain('8 total · 2');
    });
  });

  describe.each(WIDTHS)('$width', ({viewport}) => {
    it('priorities:A5 priorities:TOAST-2 priorities:TOAST-2-2 works with no plan, with no points in the toast', async () => {
      await setViewport(viewport);
      const answer = holdAnswer(completeTaskAction);
      const {rerender} = await renderPage(matrixPage(MATRIX_TASKS, null));
      await markDone(GYM.id);
      await expect.element(undoButton).toBeVisible();
      expect(readToast()).toBe('Marked done Undo');
      expect(findCard(GYM.id)).toBeNull();
      await rerender(matrixPage(withoutTask(GYM.id), null));
      answer.save();
    });
  });

  it('priorities:TOAST-1 priorities:TOAST-1-1 priorities:TOAST-3 desktop: the toast sits at the bottom middle for 5 seconds, held while the mouse is over it, and the one-off stays done after', async () => {
    const answer = holdAnswer(completeTaskAction);
    const {rerender} = await renderPage(matrixPage());
    await markDone(GYM.id);
    await rerender(matrixPage(withoutTask(GYM.id)));
    answer.save();
    await expect.element(undoButton).toBeVisible();

    const {left, width, bottom} = boxOf(toast);
    expect(
      Math.abs(left + width / 2 - DESKTOP_VIEWPORT.width / 2),
    ).toBeLessThan(2);
    expect(DESKTOP_VIEWPORT.height - bottom).toBeGreaterThan(0);
    expect(DESKTOP_VIEWPORT.height - bottom).toBeLessThan(40);

    await page.getByText('My Priorities').hover();
    const clock = getToastClock();
    const bar = (clock.effect as KeyframeEffect).target!;
    expect(clock.effect!.getTiming().duration).toBe(5000);
    expect(bar.checkVisibility({visibilityProperty: true})).toBe(true);
    const widthBefore = bar.getBoundingClientRect().width;
    await expect
      .poll(() => bar.getBoundingClientRect().width)
      .toBeLessThan(widthBefore);

    await toast.hover();
    await expect.poll(() => clock.playState).toBe('paused');
    await page.getByText('My Priorities').hover();
    await expect.poll(() => clock.playState).toBe('running');

    clock.finish();
    await expect.element(toast).not.toBeInTheDocument();
    expect(findCard(GYM.id)).toBeNull();
    expect(undoCompleteTaskAction).not.toHaveBeenCalled();
  });

  it('priorities:TOAST-1 priorities:TOAST-1-2 mobile: the toast sits above the tab bar', async () => {
    await useMobileWidth();
    const answer = holdAnswer(completeTaskAction);
    const {rerender} = await renderPage(matrixPage());
    await markDone(GYM.id);
    await expect.element(undoButton).toBeVisible();
    const gap = MOBILE_VIEWPORT.height - boxOf(toast).bottom;
    expect(gap).toBeGreaterThan(TAB_BAR_PX);
    expect(gap).toBeLessThan(TAB_BAR_PX + 40);
    expect(getToastClock().effect!.getTiming().duration).toBe(5000);
    await rerender(matrixPage(withoutTask(GYM.id)));
    answer.save();
  });

  it('priorities:TOAST-4 a second one-off marked done takes the toast over, with its own 5 seconds', async () => {
    const first = holdAnswer(completeTaskAction);
    const second = holdAnswer(completeTaskAction);
    const undo = holdAnswer(undoCompleteTaskAction);
    const {rerender} = await renderPage(matrixPage());
    await markDone(GYM.id);
    await expect.poll(readToast).toContain('+3 pts');
    getToastClock().currentTime = 4000;

    await markDone(DENTIST.id);
    await expect.poll(readToast).toContain('+2 pts');
    expect(toast.elements()).toHaveLength(1);
    expect(Number(getToastClock().currentTime)).toBeLessThan(3000);

    await rerender(
      matrixPage(
        MATRIX_TASKS.filter(({id}) => id !== GYM.id && id !== DENTIST.id),
      ),
    );
    first.save();
    second.save();
    await undoButton.click();
    await expect
      .poll(() =>
        vi.mocked(undoCompleteTaskAction).mock.calls.map(([id]) => id),
      )
      .toEqual([DENTIST.id]);
    await expect.element(toast).not.toBeInTheDocument();
    await rerender(matrixPage(withoutTask(GYM.id)));
    undo.save();
    await waitToSettle();
    expect(findCard(GYM.id)).toBeNull();
  });
});

describe('undoing', () => {
  it('priorities:A6 priorities:MV-4 priorities:MV-6 priorities:MV-7 waits for the save, puts the card back where it was, and takes it off again when refused', async () => {
    const completion = holdAnswer(completeTaskAction);
    const undo = holdAnswer(undoCompleteTaskAction);
    const {rerender} = await renderPage(matrixPage());
    await markDone(GYM.id);
    await undoButton.click();
    await expect.element(toast).not.toBeInTheDocument();
    await waitToSettle();
    expect(undoCompleteTaskAction).not.toHaveBeenCalled();

    await rerender(matrixPage(withoutTask(GYM.id)));
    completion.save();
    await expect.poll(readMatrix).toEqual(TITLES);
    expect(readText(document.body)).toContain('8 total · 2');
    expect(vi.mocked(undoCompleteTaskAction).mock.calls).toEqual([
      [GYM.id, {status: TaskStatus.BACKLOG, detach: true}],
    ]);

    undo.refuse();
    await expect.poll(() => findCard(GYM.id)).toBeNull();
    expect(readText(document.body)).toContain('7 total · 2');
  });

  it('priorities:A5 priorities:A6 priorities:MV-4 a tracked one-off is marked done too, and comes back tracked', async () => {
    const completion = holdAnswer(completeTaskAction);
    const undo = holdAnswer(undoCompleteTaskAction);
    const {rerender} = await renderPage(matrixPage());
    await markDone(GIFT.id);
    await expect.element(undoButton).toBeVisible();
    expect(findCard(GIFT.id)).toBeNull();
    expect(readText(document.body)).toContain('7 total · 1');
    await rerender(matrixPage(withoutTask(GIFT.id)));
    completion.save();

    await undoButton.click();
    await expect.poll(readMatrix).toEqual(TITLES);
    expect(readLowerText(getCard(GIFT.id))).toContain('this week');
    expect(vi.mocked(undoCompleteTaskAction).mock.calls).toEqual([
      [GIFT.id, {status: TaskStatus.TODO, detach: false}],
    ]);
    await rerender(matrixPage());
    undo.save();
  });
});

// ─── The add form ──────────────────────────────────────────────────────────

const form = page.getByRole('dialog');
const titleField = form.getByPlaceholder('e.g. File tax report');
const descriptionField = form.getByPlaceholder(
  'Optional details about this task',
);
const submitButton = form.getByRole('button', {name: 'Add to matrix'});

/** Opens the form: a quadrant's Add on desktop, the title bar's + on a phone. */
const openAddForm = async (quadrant: PriorityQuadrant = MAYBE_LATER) => {
  if (window.innerWidth === DESKTOP_VIEWPORT.width) {
    await page
      .elementLocator(getQuadrant(quadrant))
      .getByRole('button', {name: 'Add', exact: true})
      .click();
  } else {
    await page.getByTitle('Add priority task').click();
  }
  await expect.element(form).toBeVisible();
};

/** The form's panel, once it has finished coming in. */
const getFormBox = async () => {
  const panel = form.element().firstElementChild!;
  await Promise.all(panel.getAnimations().map(({finished}) => finished));
  return panel.getBoundingClientRect();
};

const NEW_TASK: TaskItem = {
  ...GYM,
  id: 'new-task',
  title: 'Water the plants',
  description: null,
  size: TaskSize.EXTRA_SMALL,
  points: 1,
};

describe('add form', () => {
  it('priorities:ADD-1 priorities:ADD-1-1 priorities:ADD-2 priorities:ADD-4 priorities:ADD-4-1 priorities:ADD-5 priorities:A7 priorities:TOAST-5 priorities:TOAST-5-1 desktop: a centred form for the quadrant pressed, which closes once the card is there, with no toast', async () => {
    const answer = holdAnswer(createAdhocTaskAction);
    const {rerender} = await renderPage(matrixPage());
    await openAddForm(MAYBE_LATER);
    const {left, right, top, bottom} = await getFormBox();
    expect(
      Math.abs((left + right) / 2 - DESKTOP_VIEWPORT.width / 2),
    ).toBeLessThan(2);
    expect(
      Math.abs((top + bottom) / 2 - DESKTOP_VIEWPORT.height / 2),
    ).toBeLessThan(2);
    expect(form.getByText('Quadrant').elements()).toEqual([]);

    // The title is required; the description isn't
    await submitButton.click();
    await waitToSettle();
    expect(createAdhocTaskAction).not.toHaveBeenCalled();
    await titleField.fill(NEW_TASK.title);
    await submitButton.click();
    await expect
      .poll(() => vi.mocked(createAdhocTaskAction).mock.calls)
      .toEqual([
        [
          {
            title: NEW_TASK.title,
            description: '',
            size: TaskSize.EXTRA_SMALL,
            quadrant: MAYBE_LATER,
          },
        ],
      ]);

    // The fields go as soon as the form closes; its box fades out after them
    answer.save();
    await waitToSettle();
    expect(titleField.elements()).toHaveLength(1);
    await rerender(
      matrixPage([...MATRIX_TASKS, {...NEW_TASK, quadrant: MAYBE_LATER}]),
    );
    await expect.element(form).not.toBeInTheDocument();
    expect(readTitles(MAYBE_LATER)).toHaveLength(3);
    await waitToSettle();
    expect(
      toast.elements().filter(element => element.checkVisibility()),
    ).toEqual([]);
  });

  it('priorities:ADD-1 priorities:ADD-1-2 priorities:ADD-4 priorities:ADD-4-2 priorities:A7 priorities:TOAST-5 priorities:TOAST-5-2 mobile: a sheet that asks for the quadrant, and a toast that names it', async () => {
    await useMobileWidth();
    const answer = holdAnswer(createAdhocTaskAction);
    const {rerender} = await renderPage(matrixPage());
    await openAddForm();
    expect(Math.round((await getFormBox()).bottom)).toBe(
      MOBILE_VIEWPORT.height,
    );

    const [doFirst, schedule, squeezeIn, maybeLater] = [
      'Do First',
      'Schedule',
      'Squeeze In',
      'Maybe Later',
    ].map(name => form.getByRole('button', {name, exact: true}));
    const isBeside = (start: Locator, end: Locator) =>
      boxOf(start).top === boxOf(end).top &&
      boxOf(start).right <= boxOf(end).left;
    expect(isBeside(doFirst, schedule)).toBe(true);
    expect(isBeside(squeezeIn, maybeLater)).toBe(true);
    expect(boxOf(squeezeIn).top).toBeGreaterThanOrEqual(boxOf(doFirst).bottom);

    await squeezeIn.click();
    await titleField.fill(NEW_TASK.title);
    await submitButton.click();
    await rerender(
      matrixPage([...MATRIX_TASKS, {...NEW_TASK, quadrant: SQUEEZE_IN}]),
    );
    answer.save();
    await expect.element(form).not.toBeInTheDocument();
    expect(
      vi
        .mocked(createAdhocTaskAction)
        .mock.calls.map(
          ([input]) => (input as {quadrant: PriorityQuadrant}).quadrant,
        ),
    ).toEqual([SQUEEZE_IN]);

    await expect.element(toast).toBeVisible();
    expect(readToast()).toBe('Added to Squeeze In');
    const clock = getToastClock();
    expect(clock.effect!.getTiming().duration).toBe(2500);
    clock.finish();
    await expect.element(toast).not.toBeInTheDocument();
  });

  it('priorities:ADD-4-2 priorities:ADD-6 mobile: Schedule is picked at first, and a one-off that fails to save leaves the form as it was, with an error', async () => {
    await useMobileWidth();
    const answer = holdAnswer(createAdhocTaskAction);
    await renderPage(matrixPage());
    await openAddForm();
    await titleField.fill(NEW_TASK.title);
    await descriptionField.fill('The ones by the window');
    await submitButton.click();
    await expect
      .poll(() => vi.mocked(createAdhocTaskAction).mock.calls)
      .toEqual([
        [
          {
            title: NEW_TASK.title,
            description: 'The ones by the window',
            size: TaskSize.EXTRA_SMALL,
            quadrant: SCHEDULE,
          },
        ],
      ]);

    answer.refuse();
    await expect.element(form.getByText('Refused')).toBeVisible();
    await expect.element(titleField).toHaveValue(NEW_TASK.title);
    await expect
      .element(descriptionField)
      .toHaveValue('The ones by the window');
  });

  it("priorities:ADD-3 says what a one-off is, each size's points, the hours the picked one takes, and to split L and XL", async () => {
    await renderPage(matrixPage());
    await openAddForm();
    await expect
      .element(form.getByText(/they don't repeat and never expire/))
      .toBeVisible();
    const splitHint = form.getByText('Consider splitting into smaller tasks');

    for (const {label, points, hours, isLarge} of [
      {label: 'XS', points: 1, hours: '~1 hour of effort', isLarge: false},
      {label: 'S', points: 2, hours: '~2 hours of effort', isLarge: false},
      {label: 'M', points: 3, hours: '~3 hours of effort', isLarge: false},
      {label: 'L', points: 5, hours: '~5 hours of effort', isLarge: true},
      {label: 'XL', points: 8, hours: '~8 hours of effort', isLarge: true},
    ]) {
      await form
        .getByRole('button', {name: new RegExp(`^${label} ?${points}$`)})
        .click();
      await expect.element(form.getByText(hours)).toBeVisible();
      expect(splitHint.elements()).toHaveLength(isLarge ? 1 : 0);
    }
  });

  describe.each(WIDTHS)('$width', ({viewport}) => {
    it('priorities:A8 Cancel and the close button close the form with nothing added; a press outside leaves it open', async () => {
      await setViewport(viewport);
      await renderPage(matrixPage());
      // The header's close button, then the footer's Cancel
      for (const index of [0, 1]) {
        await openAddForm();
        await form.click({position: {x: 10, y: 10}});
        await waitToSettle();
        await expect.element(form).toBeVisible();
        await form.getByRole('button', {name: 'Cancel'}).nth(index).click();
        await expect.element(form).not.toBeInTheDocument();
      }
      expect(createAdhocTaskAction).not.toHaveBeenCalled();
      expect(readMatrix()).toEqual(TITLES);
    });
  });
});
