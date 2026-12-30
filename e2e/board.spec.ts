// Spec: design/specs/board.md
/**
 * The board's journeys, each step named by the action it takes. What each
 * screen shows is held by the component tests next to the board's
 * components; here every journey runs end to end on its own seeded user.
 */
import {getThisWeek, newHabit} from '../test/factories';
import {PlanMode, TaskStatus, TaskType} from '@/utils/enums';
import type {Page} from '@playwright/test';
import {
  completeSelectedCard,
  completeTodoCard,
  countRingCelebrations,
  expectNoCelebration,
  findBacklogCount,
  findBacklogGroup,
  findBacklogSections,
  findBoardCard,
  findBoardColumn,
  findCardOf,
  findColumnCount,
  findDayCell,
  findDayList,
  findDayListRows,
  findOpenBacklog,
  findPileSheets,
  findRingRow,
  findTodayCell,
  findTodoCard,
  findTopCardTitle,
  openBacklog,
  pressTodoCard,
  pullWithTap,
  readArcLength,
  readKeyframesStart,
  readMarkFills,
  readProgressLabel,
  sendQueuedStep,
  trackRingCelebrations,
} from './actions/board';
import {expect, openPage, reloadPage, test, type Seed} from './fixtures';

const HABIT_TITLE = 'Flashcards';
const PROJECT_TITLE = 'Spanish course';
const STEP_TITLE = 'Unit 1 — Daily routines';
const NEXT_STEP_TITLE = 'Unit 2 — At the market';
const THIRD_STEP_TITLE = 'Unit 3 — Asking the way';
/** How often the journeys' weekly habit runs: two tasks in the backlog. */
const HABIT_RUNS = 2;
const BACKLOG_EMPTY_TITLE = "Everything's on deck!";
const DAY_CLEAR_TITLE = 'All clear for the day';
/** The hints the backlog showed under its header before BL-20. */
const OLD_BACKLOG_HINTS = [
  'Drag tasks left to Todo to start working',
  'Tap to pull a task onto the board',
];
const CLOSE_DAY_LIST = "Close the day's list";
/** The habit kind's arc on a ring (TaskKind.HABIT). */
const HABIT_ARC = 'HABIT';
/** Where Start a plan leads, wherever the app is served. */
const PLAN_PAGE = /\/kanban\/plans\/new$/;

test('J1 a new user starts their first plan', async ({page}) => {
  const startPlan = page.getByRole('link', {name: 'Create your first plan'});

  await test.step('ST-1 the empty board asks for a first plan', async () => {
    await openPage(page, '/kanban');
    await expect(startPlan).toBeVisible();
  });

  await test.step('A1 start a plan', async () => {
    await startPlan.click();
    await page.waitForURL(PLAN_PAGE);
  });
});

test("J2 a returning user sees last week's recap and starts this week's plan", async ({
  page,
  seed,
}) => {
  // Last week: a habit that ran twice, done once
  const {plan} = await seed.createWeek({
    mode: PlanMode.NORMAL,
    newTemplates: [newHabit(HABIT_TITLE, TaskType.WEEKLY, 2)],
  });
  await seed.moveTasksByTitle(plan.planId, [[HABIT_TITLE, TaskStatus.DONE]]);
  await seed.endWeek(plan.planId);

  await test.step("ST-2 the empty board shows last week's recap", async () => {
    await openPage(page, '/kanban');
    await expect(page.getByText('50%')).toBeVisible();
    await expect(page.getByText('1/2')).toBeVisible();
  });

  await test.step('A1 start a plan', async () => {
    await page.getByRole('link', {name: 'Create new plan'}).click();
    await page.waitForURL(PLAN_PAGE);
  });
});

/** A week with a weekly habit's two tasks and a project's steps, all in the backlog. */
const seedGroupedWeek = async (
  seed: Seed,
  stepTitles = [STEP_TITLE, NEXT_STEP_TITLE],
) => {
  const project = await seed.createProjectWithSteps(PROJECT_TITLE, stepTitles);
  const {plan} = await seed.createWeek({
    newTemplates: [newHabit(HABIT_TITLE, TaskType.WEEKLY, HABIT_RUNS)],
    addProjectStepIds: project.steps.map(({id}) => id),
  });
  return plan;
};

/** A week with only a weekly habit's two tasks, both in the backlog. */
const seedHabitWeek = (seed: Seed) =>
  seed.createWeek({
    newTemplates: [newHabit(HABIT_TITLE, TaskType.WEEKLY, HABIT_RUNS)],
  });

const closeBacklog = (page: Page, isMobile: boolean) =>
  (isMobile ? page.getByRole('dialog') : page)
    .getByTitle('Close backlog')
    .filter({visible: true})
    .click();

/** Whether a card's first dot or segment is filled and the rest are not. */
const isOnlyFirstMarkFilled = (fills: string[]) =>
  fills.length > 1 &&
  fills.slice(1).every(fill => fill !== fills[0]) &&
  new Set(fills.slice(1)).size === 1;

/** A group's card is plain: nothing behind it, so no +N more and no pile. */
const expectPlainCard = async (
  page: Page,
  isMobile: boolean,
  title: string,
) => {
  const group = findBacklogGroup(page, isMobile, title);
  await expect(group).not.toContainText('more');
  await expect(findPileSheets(group)).toHaveCount(0);
  await expect(group.getByRole('list')).toHaveCount(0);
};

/** A group's card with tasks behind it: +N more, on a pile of N sheets (up to three). */
const expectBehind = async (
  page: Page,
  isMobile: boolean,
  title: string,
  behindCount: number,
) => {
  const group = findBacklogGroup(page, isMobile, title);
  await expect(group).toContainText(`+${behindCount} more`);
  await expect(findPileSheets(group)).toHaveCount(behindCount);
};

/** A finished card in Done: its first dot or segment filled, the rest empty. */
const expectFirstMarkFilled = async (page: Page, title: string) => {
  const card = findCardOf(findBoardCard(page, 'DONE', title));
  expect(isOnlyFirstMarkFilled(await readMarkFills(card))).toBe(true);
};

/** Closes the open day's list on mobile: its sheet's own close button. */
const closeDaySheet = (page: Page) =>
  page
    .locator('dialog[open] .modal-box')
    .getByRole('button', {name: CLOSE_DAY_LIST})
    .click();

/** A press on the dimmed board around a sheet, away from the sheet itself. */
const pressOutsideSheet = (page: Page) =>
  page
    .locator('dialog[open] .modal-backdrop')
    .click({position: {x: 16, y: 16}});

/** The Done column, which only desktop has (COL-6). */
const findDoneColumn = (page: Page) => findBoardColumn(page, 'DONE');

/** J12 on desktop, J13 on a phone: the same data and the same steps. */
const runWeeksWork = async ({
  page,
  seed,
  isMobile,
}: {
  page: Page;
  seed: Seed;
  isMobile: boolean;
}) => {
  await seedGroupedWeek(seed, [STEP_TITLE, NEXT_STEP_TITLE, THIRD_STEP_TITLE]);
  const todoCount = findColumnCount(page, 'TODO');
  const todayCell = findTodayCell(page);

  await test.step("board:ST-4 the board: Todo and Done are empty, and today's ring reads 0 of 0 done", async () => {
    await openPage(page, '/kanban');
    await expect(todoCount).toHaveText('0');
    if (isMobile) await expect(findDoneColumn(page)).toHaveCount(0);
    else await expect(findColumnCount(page, 'DONE')).toHaveText('0');
    await expect(todayCell).toContainText('0 of 0 done');
    await expect(findBacklogCount(page, isMobile, false)).toHaveText('5');
  });

  await test.step('board:A2 board:BL-9 board:BL-11 board:BL-8 board:BL-20 open the backlog: a group per habit and per project, each on a pile of what waits behind, and no hint', async () => {
    await openBacklog(page);
    const backlog = findOpenBacklog(page, isMobile);
    await expect(findBacklogSections(page, isMobile)).toHaveText([
      'Habits',
      'Projects',
    ]);
    await expect(backlog.getByRole('heading', {level: 3})).toHaveText([
      HABIT_TITLE,
      STEP_TITLE,
    ]);
    await expectBehind(page, isMobile, HABIT_TITLE, 1);
    await expectBehind(page, isMobile, STEP_TITLE, 2);
    await expect(findBacklogCount(page, isMobile, true)).toHaveText('5');
    for (const hint of OLD_BACKLOG_HINTS) {
      await expect(backlog).not.toContainText(hint);
    }
  });

  await test.step("board:A8 board:BL-12 open the project's queue: the two steps behind show in place of its pile", async () => {
    const group = findBacklogGroup(page, isMobile, STEP_TITLE);
    await group.getByRole('button', {name: '+2 more', exact: true}).click();
    await expect(group.getByRole('listitem')).toHaveText([
      `2${NEXT_STEP_TITLE}`,
      `3${THIRD_STEP_TITLE}`,
    ]);
    await expect(findPileSheets(group)).toHaveCount(0);
  });

  await test.step("board:A9 board:BL-13 board:RING-2 tap ↑ on the queue's last row: the third step is in Todo, the card keeps its first step over the second, and today's ring counts it", async () => {
    await sendQueuedStep(page, isMobile, THIRD_STEP_TITLE);
    await expect(findTodoCard(page, THIRD_STEP_TITLE)).toBeAttached();
    await expect(todoCount).toHaveText('1');
    await expect(findBacklogCount(page, isMobile, true)).toHaveText('4');
    const group = findBacklogGroup(page, isMobile, STEP_TITLE);
    await expect(group).toContainText('+1 more');
    await expect(group.getByRole('listitem')).toHaveText([
      `2${NEXT_STEP_TITLE}`,
    ]);
    await expect(todayCell).toContainText('0 of 1 done');
  });

  await test.step("board:A9 board:BL-13 board:RING-2 tap ↑ Todo on the project's card: its first step is in Todo above the third, its second step comes up as a plain card, and today's ring counts it", async () => {
    await pullWithTap(page, isMobile, STEP_TITLE);
    await expect(
      findBoardColumn(page, 'TODO').getByRole('heading', {level: 3}),
    ).toHaveText([STEP_TITLE, THIRD_STEP_TITLE]);
    await expect(todoCount).toHaveText('2');
    await expect(findBacklogCount(page, isMobile, true)).toHaveText('3');
    await expectPlainCard(page, isMobile, NEXT_STEP_TITLE);
    await expect(todayCell).toContainText('0 of 2 done');
  });

  await test.step("board:A9 board:BL-13 board:RING-2 tap ↑ Todo on the habit's card: its second task comes up, and the backlog stays open", async () => {
    await pullWithTap(page, isMobile, HABIT_TITLE);
    await expect(findOpenBacklog(page, isMobile)).toBeVisible();
    await expect(todoCount).toHaveText('3');
    await expect(findBacklogCount(page, isMobile, true)).toHaveText('2');
    await expectPlainCard(page, isMobile, HABIT_TITLE);
    await expect(todayCell).toContainText('0 of 3 done');
  });

  await test.step('board:A3 close the backlog', async () => {
    await closeBacklog(page, isMobile);
    await expect(findBacklogCount(page, isMobile, false)).toHaveText('2');
    if (isMobile) await expect(page.getByRole('dialog')).toBeHidden();
  });

  await test.step('board:A10 board:TAP-1 select the habit task: it shows its ✓ Complete', async () => {
    await pressTodoCard(page, HABIT_TITLE);
    await expect(findTodoCard(page, HABIT_TITLE)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      page.getByRole('button', {name: `Complete ${HABIT_TITLE}`}),
    ).toBeVisible();
  });

  await test.step(
    isMobile
      ? "board:A12 board:COL-6 board:RING-3 complete it: it leaves Todo, the board has no Done, and today's ring counts it"
      : "board:A12 board:CARD-7 board:FX-5 board:RING-3 complete it: it's on top of Done and glows, its dot fills, and today's ring counts it",
    async () => {
      await completeSelectedCard(page, HABIT_TITLE);
      await expect(findTodoCard(page, HABIT_TITLE)).toHaveCount(0);
      await expect(todoCount).toHaveText('2');
      if (isMobile) {
        await expect(findDoneColumn(page)).toHaveCount(0);
      } else {
        await expect(findTopCardTitle(page, 'DONE')).toHaveText(HABIT_TITLE);
        const habitCard = findCardOf(findBoardCard(page, 'DONE', HABIT_TITLE));
        await expect(habitCard).toHaveClass(/fx-done-in/);
        // The glow as the build ships it: it starts from a frame around the card
        expect(
          await readKeyframesStart(page, 'fx-done-in', 'box-shadow'),
        ).toContain('2px');
        await expectFirstMarkFilled(page, HABIT_TITLE);
        expect(await readProgressLabel(habitCard)).toBe(
          `1 of ${HABIT_RUNS} done this week`,
        );
        await expect(findColumnCount(page, 'DONE')).toHaveText('1');
      }
      await expect(todayCell).toContainText('1 of 3 done');
      expect(await readArcLength(todayCell, HABIT_ARC)).toBeGreaterThan(0);
    },
  );

  await test.step(`board:A13 board:DAY-3${isMobile ? ' board:DAY-2' : ''} open today's list: it lists the habit task`, async () => {
    await todayCell.click();
    if (isMobile) await expect(page.locator('dialog[open]')).toBeVisible();
    await expect(findDayListRows(page, isMobile)).toHaveText([HABIT_TITLE]);
  });

  await page.reload();
  await expect(findTodoCard(page, STEP_TITLE)).toBeAttached();
  await expect(findTodoCard(page, THIRD_STEP_TITLE)).toBeAttached();
  await expect(todayCell).toContainText('1 of 3 done');
  if (isMobile) {
    await expect(findTodoCard(page, HABIT_TITLE)).toHaveCount(0);
    await todayCell.click();
    await expect(findDayListRows(page, true)).toHaveText([HABIT_TITLE]);
    await closeDaySheet(page);
  } else {
    const habitCard = findCardOf(findBoardCard(page, 'DONE', HABIT_TITLE));
    await expect(habitCard).toBeAttached();
    await expect(habitCard).not.toHaveClass(/fx-done-in/);
  }
  await expect(findBacklogCount(page, isMobile, false)).toHaveText('2');
  await openBacklog(page);
  await expectPlainCard(page, isMobile, HABIT_TITLE);
  await expectPlainCard(page, isMobile, NEXT_STEP_TITLE);
};

test("board:J12 board:J12-1 board:J12-2 board:J12-3 board:J12-4 board:J12-5 board:J12-6 board:J12-7 board:J12-8 board:J12-9 board:J12-10 board:J12-11 a week's work on desktop: grouped, pulled in any order, completed, and it all stays", async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(isMobile, 'J13 is the same week on a phone');
  await runWeeksWork({page, seed, isMobile});
});

test("board:J13 board:J13-1 board:J13-2 board:J13-3 board:J13-4 board:J13-5 a week's work on mobile: pulled with ↑ Todo, completed into today's ring, and it all stays", async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J12 is the same week on desktop');
  await runWeeksWork({page, seed, isMobile});
});

/** J15 on desktop, J16 on a phone: the same data and the same steps. */
const runWrapUpTheDay = async ({
  page,
  seed,
  isMobile,
}: {
  page: Page;
  seed: Seed;
  isMobile: boolean;
}) => {
  await trackRingCelebrations(page);
  const plan = await seedGroupedWeek(seed);
  await seed.moveTasksByTitle(plan.planId, [
    [HABIT_TITLE, TaskStatus.TODO],
    [STEP_TITLE, TaskStatus.TODO],
  ]);
  const dayClear = findBoardColumn(page, 'TODO').getByText(DAY_CLEAR_TITLE);
  const todayCell = findTodayCell(page);
  const habitCard = findTodoCard(page, HABIT_TITLE);
  const stepCard = findTodoCard(page, STEP_TITLE);

  /** Where a completed card went: on top of Done on desktop, off the board on mobile. */
  const expectCompleted = async (title: string) => {
    await expect(findTodoCard(page, title)).toHaveCount(0);
    if (isMobile) {
      await expect(findDoneColumn(page)).toHaveCount(0);
      return;
    }
    await expect(findTopCardTitle(page, 'DONE')).toHaveText(title);
    await expectFirstMarkFilled(page, title);
  };

  await test.step("ST-4 the board: two cards in Todo, nothing done, and today's ring reads 0 of 2 done", async () => {
    await openPage(page, '/kanban');
    await expect(findColumnCount(page, 'TODO')).toHaveText('2');
    if (!isMobile) await expect(findColumnCount(page, 'DONE')).toHaveText('0');
    await expect(todayCell).toContainText('0 of 2 done');
  });

  await test.step('A10 TAP-1 select the habit task, then the step: the selection moves to the step', async () => {
    await pressTodoCard(page, HABIT_TITLE);
    await expect(habitCard).toHaveAttribute('aria-pressed', 'true');
    await pressTodoCard(page, STEP_TITLE);
    await expect(stepCard).toHaveAttribute('aria-pressed', 'true');
    await expect(habitCard).toHaveAttribute('aria-pressed', 'false');
  });

  await test.step('A11 TAP-2 press the step again, away from its ✓ Complete: it goes back to normal, and nothing is finished', async () => {
    await stepCard.click({position: {x: 12, y: 12}});
    await expect(stepCard).toHaveAttribute('aria-pressed', 'false');
    await expect(findColumnCount(page, 'TODO')).toHaveText('2');
    await expect(todayCell).toContainText('0 of 2 done');
  });

  await test.step(`A10 A12 ${isMobile ? 'COL-6' : 'CARD-7'} RING-3 select the habit task and complete it: today's ring reads 1 of 2 done`, async () => {
    await completeTodoCard(page, HABIT_TITLE);
    await expectCompleted(HABIT_TITLE);
    await expect(stepCard).toBeAttached();
    await expect(todayCell).toContainText('1 of 2 done');
    expect(await readArcLength(todayCell, HABIT_ARC)).toBeGreaterThan(0);
    expect(await countRingCelebrations(page)).toBe(0);
  });

  await test.step(`A10 A12 ${isMobile ? 'COL-6' : 'CARD-7'} RING-5 FX-4 COL-8 select the step and complete it: today's ring closes and celebrates, and the empty Todo says the day is clear`, async () => {
    const readFrame = () =>
      todayCell.evaluate(cell => getComputedStyle(cell).borderTopColor);
    const openFrame = await readFrame();
    await completeTodoCard(page, STEP_TITLE);
    await expectCompleted(STEP_TITLE);
    await expect(todayCell).toContainText('All 2 done');
    await expect(todayCell.locator('.fx-ring-check')).toBeVisible();
    await expect.poll(readFrame).not.toBe(openFrame);
    await expect.poll(() => countRingCelebrations(page)).toBe(1);
    await expect(dayClear).toBeVisible();
  });

  await reloadPage(page);
  await expect(todayCell).toContainText('All 2 done');
  await expect(dayClear).toBeVisible();
  await expectNoCelebration(page);
  if (isMobile) {
    await todayCell.click();
    await expect(findDayListRows(page, true)).toHaveText([
      HABIT_TITLE,
      `${STEP_TITLE}${PROJECT_TITLE}`,
    ]);
  } else {
    await expect(findColumnCount(page, 'DONE')).toHaveText('2');
  }
};

test('J15 wrap up the day on desktop', async ({page, seed, isMobile}) => {
  test.skip(isMobile, 'J16 is the same day on a phone');
  await runWrapUpTheDay({page, seed, isMobile});
});

test("J16 wrap up the day on mobile: completed cards leave the board for today's list", async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J15 is the same day on desktop');
  await runWrapUpTheDay({page, seed, isMobile});
});

const DAILY_HABIT_TITLE = 'Stretch';
const ONE_OFF_TITLE = 'Book the dentist';
/** The cells' short day names, Monday first (Board.Rings.Days). */
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Other days a 390 px row fits beside today (RING-1). */
const MOBILE_OTHER_DAYS = 3;

/**
 * J17 on desktop, J18 on a phone. The spec's week is seen on a Wednesday;
 * the server's clock can't be frozen (.claude/rules/project/tests.md › e2e), so the journey
 * runs on the real week, with the spec's Monday and Tuesday as the two days
 * before today. A week that has no two days before today yet (Monday,
 * Tuesday) can't hold it.
 */
const runLookBack = async ({
  page,
  seed,
  isMobile,
}: {
  page: Page;
  seed: Seed;
  isMobile: boolean;
}) => {
  const {dates, todayIndex} = getThisWeek();
  const [firstIndex, secondIndex] = [todayIndex - 2, todayIndex - 1];
  const [firstDate, secondDate] = [dates[firstIndex], dates[secondIndex]];
  const [firstName, secondName] = [
    DAY_NAMES[firstIndex],
    DAY_NAMES[secondIndex],
  ];

  // A habit that runs twice a day and a one-off: both of the first day's
  // habit tasks and the one-off done that day, one of the second day's
  // habit tasks done and the other expired, and nothing done today
  const oneOff = await seed.createOneOff({title: ONE_OFF_TITLE});
  const {plan} = await seed.createWeek({
    newTemplates: [newHabit(DAILY_HABIT_TITLE, TaskType.DAILY, 2)],
    addOneOffTaskIds: [oneOff.id],
  });
  await seed.createEarlierDay(plan.planId, {
    date: firstDate,
    habitTitle: DAILY_HABIT_TITLE,
    doneCount: 2,
    expiredCount: 0,
    alsoFinished: [ONE_OFF_TITLE],
  });
  await seed.createEarlierDay(plan.planId, {
    date: secondDate,
    habitTitle: DAILY_HABIT_TITLE,
    doneCount: 1,
    expiredCount: 1,
  });

  // The days the row shows: all seven on desktop; on a 390 px phone today
  // and the three days before it, the days after filling in early in the week
  const shownFirst = isMobile ? Math.max(0, todayIndex - MOBILE_OTHER_DAYS) : 0;
  const shownLast = isMobile
    ? Math.min(dates.length - 1, shownFirst + MOBILE_OTHER_DAYS)
    : dates.length - 1;
  const firstCell = findDayCell(page, firstDate);
  const secondCell = findDayCell(page, secondDate);
  const todayCell = findTodayCell(page);
  const dayList = findDayList(page, isMobile);

  await test.step(`ST-4 RING-3 RING-4 RING-7${isMobile ? ' RING-1' : ''} the board: the first day's ring is closed, the second's half filled, and the days after today aren't buttons`, async () => {
    await openPage(page, '/kanban');
    await expect(firstCell).toHaveAttribute(
      'aria-label',
      `${firstName}: 3 of 3 done — habits 2 of 2, one-offs 1 of 1`,
    );
    await expect(firstCell.locator('.fx-ring-check')).toBeVisible();
    await expect(secondCell).toHaveAttribute(
      'aria-label',
      `${secondName}: 1 of 2 done — habits 1 of 2`,
    );
    await expect(secondCell.locator('.fx-ring-check')).toHaveCount(0);
    expect(await readArcLength(secondCell, HABIT_ARC)).toBeGreaterThan(0);
    // Today and the days before it that show are buttons; the days after
    // today that show are not
    const row = findRingRow(page);
    await expect(row.locator('[data-day-cell]')).toHaveCount(
      todayIndex - shownFirst + 1,
    );
    await expect(row.getByRole('img')).toHaveCount(shownLast - todayIndex);
    if (isMobile) {
      await expect(row.locator(':scope > div')).toHaveCount(
        shownLast - shownFirst + 1,
      );
      await expect(findDayCell(page, dates[shownFirst])).toBeVisible();
    }
  });

  await test.step(`A13 DAY-3 ${isMobile ? 'DAY-2' : 'DAY-5'} open the first day's list: three of three done, the habit tasks then the one-off`, async () => {
    await firstCell.click();
    await expect(firstCell).toHaveAttribute('aria-expanded', 'true');
    if (isMobile) {
      await expect(dayList).toBeVisible();
    } else {
      // It floats under the row, below the day's cell
      const cellBox = await firstCell.boundingBox();
      const listBox = await dayList.boundingBox();
      expect(listBox?.y).toBeGreaterThanOrEqual(
        (cellBox?.y ?? 0) + (cellBox?.height ?? 0),
      );
      await expect(
        dayList.getByRole('button', {name: CLOSE_DAY_LIST}),
      ).toBeFocused();
    }
    await expect(dayList).toContainText(firstName);
    await expect(dayList).toContainText('3 of 3 done');
    await expect(findDayListRows(page, isMobile)).toHaveText([
      DAILY_HABIT_TITLE,
      DAILY_HABIT_TITLE,
      ONE_OFF_TITLE,
    ]);
  });

  await test.step("A13 DAY-1 open the second day's list: the first day's closes", async () => {
    // On mobile the sheet covers the row: it closes first
    if (isMobile) await pressOutsideSheet(page);
    await secondCell.click();
    await expect(dayList).toHaveCount(1);
    await expect(firstCell).toHaveAttribute('aria-expanded', 'false');
    await expect(dayList).toContainText('1 of 2 done');
    await expect(findDayListRows(page, isMobile)).toHaveText([
      DAILY_HABIT_TITLE,
    ]);
  });

  await test.step(
    isMobile
      ? "A14 DAY-4 close the second day's sheet"
      : "A14 DAY-4 press the second day's cell again: the list closes",
    async () => {
      // On mobile the sheet covers the cell, so its own close button closes it
      if (isMobile) await closeDaySheet(page);
      else await secondCell.click();
      await expect(dayList).toHaveCount(0);
      await expect(secondCell).toHaveAttribute('aria-expanded', 'false');
    },
  );

  await test.step("A13 DAY-3 open today's list: nothing done yet", async () => {
    await todayCell.click();
    await expect(dayList).toContainText('Today');
    await expect(dayList).toContainText('0 of 0 done');
    await expect(dayList).toContainText('Nothing yet');
  });

  await test.step(
    isMobile
      ? 'A14 DAY-4 press outside the sheet, on the dimmed board: it closes'
      : "A14 DAY-5 press Esc: the list closes, and focus is back on today's cell",
    async () => {
      if (isMobile) {
        await pressOutsideSheet(page);
      } else {
        await page.keyboard.press('Escape');
        await expect(todayCell).toBeFocused();
      }
      await expect(dayList).toHaveCount(0);
    },
  );
};

/** Why J17 and J18 skip early in the week. */
const TOO_EARLY_IN_THE_WEEK =
  'The journey looks back at the two days before today, and this week has none yet: the server runs on the real date (.claude/rules/project/tests.md › e2e)';

test('J17 look back at a day on desktop', async ({page, seed, isMobile}) => {
  test.skip(isMobile, 'J18 is the same week on a phone');
  test.skip(getThisWeek().todayIndex < 2, TOO_EARLY_IN_THE_WEEK);
  await runLookBack({page, seed, isMobile});
});

test('J18 look back at a day on mobile: each list opens in a sheet', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J17 is the same week on desktop');
  test.skip(getThisWeek().todayIndex < 2, TOO_EARLY_IN_THE_WEEK);
  await runLookBack({page, seed, isMobile});
});

/** The emptied backlog's box, in the panel or the sheet, with a count of 0. */
const expectAllOnDeck = async (page: Page, isMobile: boolean) => {
  const backlog = findOpenBacklog(page, isMobile);
  await expect(backlog.getByText(BACKLOG_EMPTY_TITLE)).toBeVisible();
  await expect(findBacklogCount(page, isMobile, true)).toHaveText('0');
};

/** J19 on desktop, J20 on a phone: the same data and the same steps. */
const runClearBacklog = async ({
  page,
  seed,
  isMobile,
}: {
  page: Page;
  seed: Seed;
  isMobile: boolean;
}) => {
  await seedHabitWeek(seed);

  await test.step('ST-4 the board: the strip or the pill shows 2', async () => {
    await openPage(page, '/kanban');
    await expect(findBacklogCount(page, isMobile, false)).toHaveText('2');
  });

  await test.step('A2 BL-11 open the backlog: the habit on a pile of one', async () => {
    await openBacklog(page);
    await expectBehind(page, isMobile, HABIT_TITLE, 1);
    await expect(findBacklogCount(page, isMobile, true)).toHaveText('2');
  });

  await test.step('A9 BL-13 tap ↑ Todo on its card: its second task comes up as a plain card, and the backlog stays open', async () => {
    await pullWithTap(page, isMobile, HABIT_TITLE);
    await expectPlainCard(page, isMobile, HABIT_TITLE);
    await expect(findOpenBacklog(page, isMobile)).toBeVisible();
    await expect(findBacklogCount(page, isMobile, true)).toHaveText('1');
  });

  await test.step('A9 BL-19 tap ↑ Todo again: the backlog stays open and shows that everything is on deck', async () => {
    await pullWithTap(page, isMobile, HABIT_TITLE);
    await expect(findOpenBacklog(page, isMobile)).toBeVisible();
    await expectAllOnDeck(page, isMobile);
  });

  await test.step('A3 BL-19 close the backlog: the strip or the pill stays and shows 0', async () => {
    await closeBacklog(page, isMobile);
    await expect(findBacklogCount(page, isMobile, false)).toHaveText('0');
  });

  await test.step('A2 BL-19 open it again: everything is on deck again', async () => {
    await openBacklog(page);
    await expectAllOnDeck(page, isMobile);
  });
};

test('J19 clear the backlog on desktop', async ({page, seed, isMobile}) => {
  test.skip(isMobile, 'J20 is the same week on a phone');
  await runClearBacklog({page, seed, isMobile});
});

test('J20 clear the backlog on mobile', async ({page, seed, isMobile}) => {
  test.skip(!isMobile, 'J19 is the same week on desktop');
  await runClearBacklog({page, seed, isMobile});
});
