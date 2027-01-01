// Spec: design/specs/priorities.md
/**
 * The priority matrix's journeys, each step named by the action it takes.
 * What each part shows is held by the component tests next to the page; here
 * every journey runs end to end on its own seeded user.
 */
import type {Page} from '@playwright/test';
import {newHabit} from '../test/factories';
import {PriorityQuadrant, TaskSize, TaskType} from '@/utils/enums';
import {
  findBoardCard,
  findDayList,
  findDayListRows,
  findTodayCell,
} from './actions/board';
import {
  addOneOff,
  dragToQuadrant,
  findMatrixCard,
  findMoveToRow,
  findQuadrantCards,
  moveTo,
  openMoveTo,
  undoDone,
} from './actions/priorities';
import {
  expect,
  expectToSee,
  openPage,
  reloadPage,
  test,
  waitForServerAction,
  type Seed,
} from './fixtures';

const DO_FIRST_TITLE = 'Renew passport';
const SCHEDULE_TITLE = 'Set up a retirement account';
const NEW_TITLE = 'Water the plants';
/** Where Start a plan leads, wherever the app is served. */
const PLAN_PAGE = /\/kanban\/plans\/new$/;

interface JourneyOptions {
  page: Page;
  seed: Seed;
  isMobile: boolean;
}

/** J1 on desktop, J2 on a phone: the same data and the same steps. */
const runSortOut = async ({page, seed, isMobile}: JourneyOptions) => {
  const expectCounts = (total: number, tracked: number) =>
    expectToSee(
      page,
      isMobile
        ? `${total} total · ${tracked} this week`
        : `${total} total · ${tracked} tracking this week`,
    );
  const toast = page.getByRole('status').filter({visible: true});

  await seed.createWeek({
    newTemplates: [newHabit('Flashcards', TaskType.DAILY)],
  });
  await seed.createOneOff({
    title: DO_FIRST_TITLE,
    quadrant: PriorityQuadrant.DO_FIRST,
    size: TaskSize.MEDIUM,
  });
  await seed.createOneOff({
    title: SCHEDULE_TITLE,
    quadrant: PriorityQuadrant.SCHEDULE,
  });

  await test.step('priorities:ST-1 the page: each card is in its quadrant', async () => {
    await openPage(page, '/kanban/priorities');
    await expect(findQuadrantCards(page, 'Do First')).toContainText([
      DO_FIRST_TITLE,
    ]);
    await expect(findQuadrantCards(page, 'Schedule')).toContainText([
      SCHEDULE_TITLE,
    ]);
    await expectCounts(2, 0);
  });

  await test.step('priorities:A7 add a one-off to Squeeze In', async () => {
    await addOneOff(page, isMobile, NEW_TITLE, 'Squeeze In');
    await expect(findQuadrantCards(page, 'Squeeze In')).toContainText([
      NEW_TITLE,
    ]);
    if (isMobile) await expect(toast).toHaveText('Added to Squeeze In');
  });

  await test.step('priorities:A1 drag the new card onto Schedule', async () => {
    await dragToQuadrant(page, isMobile, NEW_TITLE, 'Schedule');
    await expect(findQuadrantCards(page, 'Schedule')).toContainText([
      SCHEDULE_TITLE,
      NEW_TITLE,
    ]);
    await expect(findQuadrantCards(page, 'Squeeze In')).toHaveCount(0);
  });

  await test.step("priorities:A2 priorities:A4 track Schedule's first one-off", async () => {
    await moveTo(page, isMobile, SCHEDULE_TITLE, 'Todo');
    await expect(
      findMatrixCard(page, SCHEDULE_TITLE)
        .getByText(isMobile ? '★' : 'This Week')
        .filter({visible: true}),
    ).toBeVisible();
    await expectCounts(3, 1);
  });

  await test.step("priorities:A2 priorities:A5 mark Do First's one-off done", async () => {
    await moveTo(page, isMobile, DO_FIRST_TITLE, 'Done');
    await expect(findMatrixCard(page, DO_FIRST_TITLE)).toHaveCount(0);
    await expect(toast).toContainText('Marked done · +3 pts this week');
  });

  await test.step('priorities:A6 undo it', async () => {
    await undoDone(page);
    await expect(findQuadrantCards(page, 'Do First')).toContainText([
      DO_FIRST_TITLE,
    ]);
    await expect(toast).toHaveCount(0);
  });

  await test.step('priorities:A5 mark it done again', async () => {
    await moveTo(page, isMobile, DO_FIRST_TITLE, 'Done');
    await expect(findMatrixCard(page, DO_FIRST_TITLE)).toHaveCount(0);
  });

  // Reload: what the server kept
  await reloadPage(page);
  await expect(findQuadrantCards(page, 'Schedule')).toContainText([
    SCHEDULE_TITLE,
    NEW_TITLE,
  ]);
  await expect(findQuadrantCards(page, 'Do First')).toHaveCount(0);
  await expectCounts(2, 1);

  // The board: the tracked one-off in Todo, the done one in Done or, on a
  // phone, in today's list
  await openPage(page, '/kanban');
  await expect(findBoardCard(page, 'TODO', SCHEDULE_TITLE)).toBeVisible();
  if (isMobile) {
    await findTodayCell(page).click();
    await expect(findDayList(page, isMobile)).toBeVisible();
    await expect(findDayListRows(page, isMobile)).toHaveText([DO_FIRST_TITLE]);
  } else {
    await expect(findBoardCard(page, 'DONE', DO_FIRST_TITLE)).toBeVisible();
  }
};

test("priorities:J1 priorities:J1-1 priorities:J1-2 priorities:J1-3 priorities:J1-4 priorities:J1-5 priorities:J1-6 priorities:J1-7 priorities:J1-8 priorities:J1-9 sort out the week's one-offs on desktop: added, dragged, tracked, done and undone, and it all stays", async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(isMobile, 'J2 is the same journey on a phone');
  await runSortOut({page, seed, isMobile});
});

test("priorities:J2 priorities:J2-1 priorities:J2-2 priorities:J2-3 priorities:J2-4 sort out the week's one-offs on mobile: added with +, tracked from the sheet, and the done one is in today's list", async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J1 is the same journey on desktop');
  await runSortOut({page, seed, isMobile});
});

/** J3 on desktop, J4 on a phone: the same data and the same steps. */
const runNoPlan = async ({page, seed, isMobile}: JourneyOptions) => {
  await seed.createOneOff({title: DO_FIRST_TITLE});

  await test.step('priorities:ST-2 the hint bar says there is no active plan', async () => {
    await openPage(page, '/kanban/priorities');
    await expect(findMatrixCard(page, DO_FIRST_TITLE)).toBeVisible();
    await expectToSee(page, 'you can still mark tasks done');
  });

  await test.step("priorities:A2 open the one-off's choices: Todo can't be pressed", async () => {
    await openMoveTo(page, isMobile, DO_FIRST_TITLE);
    await expect(findMoveToRow(page, 'Todo')).toBeDisabled();
  });

  await test.step('priorities:A5 mark it done', async () => {
    const saved = waitForServerAction(page, '/kanban/priorities');
    await findMoveToRow(page, 'Done').click();
    await saved;
    await expect(findMatrixCard(page, DO_FIRST_TITLE)).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('Marked doneUndo');
  });

  await test.step('priorities:A9 start a plan', async () => {
    await page.getByRole('link', {name: 'Create Plan'}).click();
    await page.waitForURL(PLAN_PAGE);
  });
};

test('priorities:J3 priorities:J3-1 priorities:J3-2 priorities:J3-3 priorities:J3-4 no plan yet on desktop: a one-off is done all the same, and the hint bar leads to the plan page', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(isMobile, 'J4 is the same journey on a phone');
  await runNoPlan({page, seed, isMobile});
});

test('priorities:J4 priorities:J4-1 no plan yet on mobile: the choices open in a sheet', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J3 is the same journey on desktop');
  await runNoPlan({page, seed, isMobile});
});
