// Spec: design/specs/projects.md
/**
 * The Projects page's journeys, each step named by the action it takes. What
 * each part shows is held by the component tests next to the page; here every
 * journey runs end to end on its own seeded user.
 */
import type {Page} from '@playwright/test';
import {newHabit} from '../test/factories';
import {TaskStatus, TaskType} from '@/utils/enums';
import {findBacklogCard, findBacklogGroup, openBacklog} from './actions/board';
import {
  PROJECTS_PATH,
  clickAndSave,
  dragStep,
  expectPath,
  findDetailTitle,
  findProjectCard,
  findStepRow,
  saveModal,
} from './actions/projects';
import {expect, openPage, reloadPage, test, type Seed} from './fixtures';

const COURSE_TITLE = 'Spanish A2 course';
const UNITS = [
  'Unit 1 — Daily routines',
  'Unit 2 — Past tense',
  'Unit 3 — At the market',
];
const EDITED_UNIT = 'Unit 1 — Mornings';
const BOOK_TITLE = 'Read Deep Work';
const BOOK_STEP = 'Part 1 — The idea';
/** Where Create plan leads, wherever the app is served. */
const PLAN_PAGE = /\/kanban\/plans\/new$/;

interface Journey {
  page: Page;
  seed: Seed;
  isMobile: boolean;
}

const button = (page: Page, name: string) =>
  page.getByRole('button', {name, exact: true}).filter({visible: true});

const seedWeek = (seed: Seed, addProjectStepIds: string[] = []) =>
  seed.createWeek({
    newTemplates: [newHabit('Flashcards', TaskType.DAILY)],
    addProjectStepIds,
  });

/** The list and the detail share the page on desktop, and take turns on a
    phone. */
const expectListBesideDetail = async (page: Page, isMobile: boolean) => {
  const card = findProjectCard(page, COURSE_TITLE);
  if (isMobile) await expect(card).toBeHidden();
  else await expect(card).toBeVisible();
};

/** J1 on desktop, J2 on a phone: the same data and the same steps. */
const runFirstProject = async ({page, seed, isMobile}: Journey) => {
  await seedWeek(seed);

  await test.step('projects:ST-1 the page says there are no projects yet', async () => {
    await openPage(page, PROJECTS_PATH);
    await expect(
      page.getByRole('heading', {name: 'No projects yet'}),
    ).toBeVisible();
  });

  await test.step('projects:A1 projects:A2 create a project: it is selected, with no steps', async () => {
    await button(page, 'New project').click();
    await saveModal(page, COURSE_TITLE, 'Create project');
    await expect(findDetailTitle(page)).toHaveText(COURSE_TITLE);
    await expect(button(page, 'Add the first step')).toBeVisible();
    await expectListBesideDetail(page, isMobile);
  });

  await test.step('projects:A11 projects:A12 add a first step and a second', async () => {
    await button(page, 'Add the first step').click();
    await saveModal(page, UNITS[0], 'Add step');
    await expectPath(page, [UNITS[0]]);
    await button(page, 'Add step').click();
    await saveModal(page, UNITS[1], 'Add step');
    await expectPath(page, [UNITS[0], UNITS[1]]);
  });

  await test.step('projects:SEL-1 reload: the project is still selected, with both steps', async () => {
    await reloadPage(page);
    await expect(findDetailTitle(page)).toHaveText(COURSE_TITLE);
    await expectPath(page, [UNITS[0], UNITS[1]]);
  });

  if (!isMobile) return;
  await test.step("projects:A4 back to the list: the project's card shows 0/2", async () => {
    await button(page, 'All projects').click();
    await expect(findDetailTitle(page)).toBeHidden();
    await expect(findProjectCard(page, COURSE_TITLE)).toContainText('0/2', {
      useInnerText: true,
    });
  });
};

test('projects:J1 projects:J1-1 projects:J1-2 projects:J1-3 projects:J1-4 a first project on desktop: created, given two steps, and it all stays', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(isMobile, 'J2 is the same project on a phone');
  await runFirstProject({page, seed, isMobile});
});

test('projects:J2 projects:J2-1 projects:J2-2 a first project on mobile: created, given two steps, and it all stays', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J1 is the same project on desktop');
  await runFirstProject({page, seed, isMobile});
});

/** J3 on desktop, J4 on a phone: the same data and the same steps. */
const runPath = async ({page, seed, isMobile}: Journey) => {
  await seed.createProjectWithSteps(COURSE_TITLE, UNITS);
  await seed.createProjectWithSteps(BOOK_TITLE, [BOOK_STEP]);
  await seedWeek(seed);
  const firstRow = findStepRow(page, UNITS[0]);
  const secondRow = findStepRow(page, UNITS[1]);
  const thirdRow = findStepRow(page, UNITS[2]);

  await test.step('projects:SEL-2 the page opens on the newer project, or on the list alone on a phone', async () => {
    await openPage(page, PROJECTS_PATH);
    await expect(findProjectCard(page, COURSE_TITLE)).toBeVisible();
    await expect(findProjectCard(page, BOOK_TITLE)).toBeVisible();
    if (isMobile) await expect(findDetailTitle(page)).toBeHidden();
    else await expect(findDetailTitle(page)).toHaveText(BOOK_TITLE);
  });

  await test.step('projects:A3 pick the older project: its path shows its three steps', async () => {
    await findProjectCard(page, COURSE_TITLE).click();
    await expect(findDetailTitle(page)).toHaveText(COURSE_TITLE);
    await expectPath(page, UNITS);
    await expectListBesideDetail(page, isMobile);
  });

  await test.step('projects:A17 put the first step on this week', async () => {
    await clickAndSave(page, firstRow.getByTitle('Put on this week'));
    await expect(firstRow).toContainText(
      isMobile ? 'backlog' : 'This week · backlog',
      {useInnerText: true},
    );
    if (isMobile) return;
    await expect(findProjectCard(page, COURSE_TITLE)).toContainText(
      '1 this week',
    );
  });

  await test.step('projects:A17 projects:A18 put the third step on this week, then take it off', async () => {
    await clickAndSave(page, thirdRow.getByTitle('Put on this week'));
    await clickAndSave(page, thirdRow.getByTitle('Take off this week'));
    await expect(thirdRow.getByTitle('Put on this week')).toBeVisible();
  });

  await test.step('projects:A16 drag the third step before the second', async () => {
    await dragStep(page, isMobile, UNITS[2], UNITS[1]);
    await expectPath(page, [UNITS[0], UNITS[2], UNITS[1]]);
  });

  await test.step("projects:A13 projects:A14 edit the first step's title", async () => {
    await firstRow.getByTitle('Edit step').click();
    await saveModal(page, EDITED_UNIT, 'Save changes');
    await expectPath(page, [EDITED_UNIT, UNITS[2], UNITS[1]]);
  });

  await test.step('projects:A13 projects:A15 delete the last step', async () => {
    await secondRow.getByTitle('Edit step').click();
    const modal = page.getByRole('dialog');
    await modal.getByRole('button', {name: 'Delete step', exact: true}).click();
    await clickAndSave(
      page,
      modal.getByRole('button', {name: 'Delete step?', exact: true}),
    );
    await expect(modal).toBeHidden();
    await expectPath(page, [EDITED_UNIT, UNITS[2]]);
  });

  await test.step("the board's backlog holds the first step, under its new title, and not the third", async () => {
    await openPage(page, '/kanban');
    await openBacklog(page);
    await expect(findBacklogCard(page, isMobile, EDITED_UNIT)).toBeVisible();
    // A step behind it would show as +1 more on its card
    await expect(
      findBacklogGroup(page, isMobile, EDITED_UNIT),
    ).not.toContainText('more');
  });
};

test('projects:J3 projects:J3-1 projects:J3-2 projects:J3-3 projects:J3-4 projects:J3-5 projects:J3-6 projects:J3-7 projects:J3-8 working through a path on desktop: onto the week and off it, reordered, edited, deleted', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(isMobile, 'J4 is the same path on a phone');
  await runPath({page, seed, isMobile});
});

test('projects:J4 projects:J4-1 projects:J4-2 working through a path on mobile: onto the week and off it, reordered, edited, deleted', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J3 is the same path on desktop');
  await runPath({page, seed, isMobile});
});

/** J5 on desktop, J6 on a phone: the same data and the same steps. */
const runPutAway = async ({page, seed, isMobile}: Journey) => {
  const finishedUnits = UNITS.slice(0, 2);
  const course = await seed.createProjectWithSteps(COURSE_TITLE, finishedUnits);
  await seed.createProjectWithSteps(BOOK_TITLE, [BOOK_STEP]);
  const {plan} = await seedWeek(
    seed,
    course.steps.map(({id}) => id),
  );
  await seed.moveTasksByTitle(
    plan.planId,
    finishedUnits.map(title => [title, TaskStatus.DONE]),
  );
  const archivedHeader = page.getByRole('button', {name: /^Archived/});
  const unarchiveButtons = button(page, 'Unarchive');

  await test.step('projects:A3 projects:DET-3 pick the finished project: the notice says all its steps are done', async () => {
    await openPage(page, PROJECTS_PATH);
    await findProjectCard(page, COURSE_TITLE).click();
    const notice = page
      .getByText(/^Add the next steps below, or archive/)
      .locator('..');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('All steps done');
  });

  await test.step('projects:A8 projects:CH-3 archive it from the notice', async () => {
    await clickAndSave(page, button(page, 'Archive'));
    await expect(findProjectCard(page, COURSE_TITLE)).toHaveCount(0);
    await expect(archivedHeader).toHaveAccessibleName(/^Archived\s*1$/);
    await expect(archivedHeader).toHaveAttribute('aria-expanded', 'false');
    if (isMobile) await expect(findDetailTitle(page)).toBeHidden();
    else await expect(findDetailTitle(page)).toHaveText(BOOK_TITLE);
  });

  await test.step('projects:A5 projects:A7 archive the newer project from its modal', async () => {
    if (isMobile) await findProjectCard(page, BOOK_TITLE).click();
    await button(page, 'Edit').click();
    const modal = page.getByRole('dialog');
    const archive = modal.getByRole('button', {name: 'Archive', exact: true});
    await archive.click();
    await expect(modal.getByText(`Archive ${BOOK_TITLE}?`)).toBeVisible();
    await clickAndSave(page, archive);
    await expect(modal).toBeHidden();
    await expect(findProjectCard(page, BOOK_TITLE)).toHaveCount(0);
    await expect(archivedHeader).toHaveAccessibleName(/^Archived\s*2$/);
    await expect(findDetailTitle(page)).toBeHidden();
    const noActive = page.getByRole('heading', {name: 'No active projects'});
    if (isMobile) await expect(noActive).toBeHidden();
    else await expect(noActive).toBeVisible();
  });

  await test.step('projects:ARC-2 reload: the Archived section is open, with both projects', async () => {
    await reloadPage(page);
    await expect(archivedHeader).toHaveAttribute('aria-expanded', 'true');
    await expect(unarchiveButtons).toHaveCount(2);
    // The newer project first
    await expect(page.getByText(/ · \d\/\d$/)).toHaveText([
      `${BOOK_TITLE} · 0/1`,
      `${COURSE_TITLE} · 2/2`,
    ]);
  });

  await test.step('projects:A9 unarchive the finished project: it is selected', async () => {
    await clickAndSave(page, unarchiveButtons.nth(1));
    await expect(findDetailTitle(page)).toHaveText(COURSE_TITLE);
    await expectPath(page, finishedUnits);
    await expectListBesideDetail(page, isMobile);
    if (isMobile) await button(page, 'All projects').click();
    await expect(archivedHeader).toHaveAccessibleName(/^Archived\s*1$/);
  });
};

test('projects:J5 projects:J5-1 projects:J5-2 projects:J5-3 projects:J5-4 projects:J5-5 putting projects away on desktop: archived from the notice and the modal, and one brought back', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(isMobile, 'J6 is the same projects on a phone');
  await runPutAway({page, seed, isMobile});
});

test('projects:J6 projects:J6-1 projects:J6-2 projects:J6-3 putting projects away on mobile: archived from the notice and the modal, and one brought back', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J5 is the same projects on desktop');
  await runPutAway({page, seed, isMobile});
});

/** J7 on desktop, J8 on a phone: the same data and the same steps. */
const runNoPlan = async ({page, seed, isMobile}: Journey) => {
  await seed.createProjectWithSteps(BOOK_TITLE, [BOOK_STEP]);

  await test.step('projects:ST-4 the warning shows, and the step cannot go on the week', async () => {
    await openPage(page, PROJECTS_PATH);
    if (isMobile) await findProjectCard(page, BOOK_TITLE).click();
    await expect(page.getByText(/^No plan for this week yet/)).toBeVisible();
    await expect(
      findStepRow(page, BOOK_STEP).getByTitle('Put on this week'),
    ).toBeDisabled();
  });

  await test.step('projects:A19 Create plan opens the plan page', async () => {
    await page.getByRole('link', {name: 'Create plan'}).click();
    await page.waitForURL(PLAN_PAGE);
  });
};

test('projects:J7 projects:J7-1 projects:J7-2 a week with no plan on desktop: the warning leads to the plan page', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(isMobile, 'J8 is the same week on a phone');
  await runNoPlan({page, seed, isMobile});
});

test('projects:J8 a week with no plan on mobile: the warning leads to the plan page', async ({
  page,
  seed,
  isMobile,
}) => {
  test.skip(!isMobile, 'J7 is the same week on desktop');
  await runNoPlan({page, seed, isMobile});
});
