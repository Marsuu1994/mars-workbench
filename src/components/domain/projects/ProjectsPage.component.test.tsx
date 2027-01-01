// Spec: design/specs/projects.md
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {commands, page, userEvent} from 'vitest/browser';
import {
  addProjectStepAction,
  archiveProjectAction,
  createProjectAction,
  deleteProjectStepAction,
  moveProjectStepAction,
  scheduleProjectStepAction,
  unarchiveProjectAction,
  unscheduleProjectStepAction,
  updateProjectAction,
  updateProjectStepAction,
} from '@/actions/projectActions';
import type {ProjectItem} from '@/lib/db/projects';
import type {TaskItem} from '@/lib/db/tasks';
import type {ProjectsPageData} from '@/types/projects';
import {TaskSize, TaskStatus} from '@/utils/enums';
import {
  ALL_ARCHIVED_PROJECTS,
  BIOMEDICAL_ID,
  FINANCE_ID,
  PROTEIN_ID,
  SCENARIO_ACTIVE_PLAN_ID,
  SCENARIO_PROJECTS,
  SCENARIO_STEPS,
  UNSCHEDULED_STEPS,
} from '@/app/design/scenarios/projects/fixtures';
import {renderPage} from '../../../../test/component/renderPage';
import {ProjectsPage} from './ProjectsPage';

vi.mock('@/actions/projectActions', () => ({
  addProjectStepAction: vi.fn(),
  archiveProjectAction: vi.fn(),
  createProjectAction: vi.fn(),
  deleteProjectStepAction: vi.fn(),
  moveProjectStepAction: vi.fn(),
  scheduleProjectStepAction: vi.fn(),
  unarchiveProjectAction: vi.fn(),
  unscheduleProjectStepAction: vi.fn(),
  updateProjectAction: vi.fn(),
  updateProjectStepAction: vi.fn(),
}));
vi.mock(
  'next/navigation',
  () => import('../../../../test/component/addressBar'),
);

// ─── The projects ──────────────────────────────────────────────────────────

/** The Design Console's projects: four active, newest first, one archived. */
const PROJECTS_DATA: ProjectsPageData = {
  projects: SCENARIO_PROJECTS,
  steps: SCENARIO_STEPS,
  activePlanId: SCENARIO_ACTIVE_PLAN_ID,
};
const BIOMEDICAL = 'Biomedical course';
const PROTEIN = 'Protein 3D viewer';
const FINANCE = 'Finance basics';
const SPANISH = 'Spanish A1';
const HOME_OFFICE = 'Home office setup';
const SPANISH_ID = SCENARIO_PROJECTS.find(({title}) => title === SPANISH)!.id;
const HOME_OFFICE_ID = SCENARIO_PROJECTS.find(
  ({title}) => title === HOME_OFFICE,
)!.id;

/** Biomedical course: two steps done, one in Todo, two upcoming. */
const LECTURES = [
  'Lecture 1 — Intro to the cell',
  'Lecture 2 — Biochemistry basics',
  'Lecture 3 — Membranes',
  'Lecture 4 — Cell signaling',
  'Lecture 5 — Genetics I',
];
/** Protein 3D viewer: a step done, one in Todo, one in the backlog, one
    upcoming. */
const FETCH_STEP = 'Fetch one structure from RCSB PDB';
const RENDER_STEP = 'Render it with Mol*';
const COLOR_STEP = 'Color-by-chain toggle';
const SEARCH_STEP = 'Search box for PDB IDs';
const SEARCH_DESCRIPTION = 'Type an ID, load the structure';

const getProject = (projectId: string) =>
  SCENARIO_PROJECTS.find(({id}) => id === projectId)!;
const getStep = (title: string) =>
  SCENARIO_STEPS.find(step => step.title === title)!;

const patchProjects = (projectId: string, patch: Partial<ProjectItem>) =>
  SCENARIO_PROJECTS.map(project =>
    project.id === projectId ? {...project, ...patch} : project,
  );
const patchSteps = (title: string, patch: Partial<TaskItem>) =>
  SCENARIO_STEPS.map(step =>
    step.title === title ? {...step, ...patch} : step,
  );

/** What an action answers when the server refuses. */
const refusal = (message: string) => ({
  error: {formErrors: [message], fieldErrors: {}},
});

// ─── The window ────────────────────────────────────────────────────────────

const DESKTOP_VIEWPORT = {width: 1280, height: 800};
const MOBILE_VIEWPORT = {width: 390, height: 844};
const useMobileWidth = () =>
  page.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height);

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** Long enough for a render to commit, before checking that nothing moved. */
const COMMIT_WINDOW_MS = 200;
const waitForCommit = () => sleep(COMMIT_WINDOW_MS);

const PROJECTS_PATH = '/kanban/projects';
const addressOf = (projectId?: string) =>
  projectId ? `${PROJECTS_PATH}?project=${projectId}` : PROJECTS_PATH;
const readAddress = () => window.location.pathname + window.location.search;
const TEST_ADDRESS = readAddress();

/** The page in a frame as tall as the window, as AppShell's <main> is. */
const toPage = (data: ProjectsPageData) => (
  <div className="h-dvh">
    <ProjectsPage {...data} />
  </div>
);

/** Opens the page at a project's address; `land` is the server's next data. */
const openProjects = async (
  data: Partial<ProjectsPageData> = {},
  projectId?: string,
) => {
  window.history.replaceState(null, '', addressOf(projectId));
  const {rerender} = await renderPage(toPage({...PROJECTS_DATA, ...data}));
  return {
    land: (nextData: Partial<ProjectsPageData>) =>
      rerender(toPage({...PROJECTS_DATA, ...nextData})),
  };
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(async () => {
  window.history.replaceState(null, '', TEST_ADDRESS);
  await page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height);
});

// ─── Finding things ────────────────────────────────────────────────────────

const button = (name: string) => page.getByRole('button', {name, exact: true});

/** The project in the detail, by the name it opens with. */
const detailTitle = page.getByRole('heading', {level: 2});
const expectDetailOf = (title: string) =>
  expect.element(detailTitle).toHaveTextContent(title);
const expectNoDetail = () =>
  expect.element(detailTitle).not.toBeInTheDocument();

/** The deepest shown elements with this text. */
const findShown = (text: string, root: ParentNode = document) =>
  [...root.querySelectorAll<HTMLElement>('*')].filter(
    element =>
      element.checkVisibility() &&
      element.innerText?.trim() === text &&
      ![...element.children].some(
        child => (child as HTMLElement).innerText?.trim() === text,
      ),
  );

/** The list's cards: each is a button that holds a project's title. */
const findCards = () =>
  [...document.querySelectorAll<HTMLElement>('button.fx-card')].filter(card =>
    card.checkVisibility(),
  );
const getCard = (title: string) => {
  const card = findCards().find(candidate =>
    candidate.innerText.includes(title),
  );
  if (!card) throw new Error(`No ${title} card`);
  return card;
};
const readCard = (title: string) => readLines(getCard(title));
const pickProject = (title: string) => userEvent.click(getCard(title));

/** An element's shown text, a line per part. */
const readLines = (element: HTMLElement) =>
  element.innerText
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

/** Every step row of the detail, in the order the page shows them. */
const findRows = () =>
  [...document.querySelectorAll<HTMLElement>('.grid')].filter(
    row => row.checkVisibility() && /^\d+$/.test(readLines(row)[0] ?? ''),
  );
const findRow = (title: string) =>
  findRows().find(row => readLines(row)[1]?.startsWith(title));
const getRow = (title: string) => {
  const row = findRow(title);
  if (!row) throw new Error(`No ${title} row`);
  return row;
};
const readRow = (title: string) => readLines(getRow(title));
/** The path as `number title`, top to bottom. */
const readPath = () =>
  findRows().map(row => readLines(row).slice(0, 2).join(' '));

const findRowButton = (title: string, label: string) =>
  [...getRow(title).querySelectorAll('button')].find(
    candidate => candidate.title === label,
  );
const getRowButton = (title: string, label: string) => {
  const rowButton = findRowButton(title, label);
  if (!rowButton) throw new Error(`No "${label}" on ${title}`);
  return rowButton;
};
const PUT_ON_WEEK = 'Put on this week';
const TAKE_OFF_WEEK = 'Take off this week';
const EDIT_STEP = 'Edit step';
const readRowButtons = (title: string) =>
  [...getRow(title).querySelectorAll('button')].map(({title: label}) => label);

const TRANSPARENT = 'rgba(0, 0, 0, 0)';
const isTinted = (title: string) =>
  getComputedStyle(getRow(title)).backgroundColor !== TRANSPARENT;

const archivedHeader = page.getByRole('button', {name: /^Archived/});
/** The rows of the open Archived section, as they read. */
const readArchivedRows = () =>
  findShown('Unarchive').map(
    unarchive => (unarchive.parentElement?.innerText ?? '').split('\n')[0],
  );
const readArchivedRowButtons = () =>
  findShown('Unarchive').flatMap(unarchive =>
    [...unarchive.parentElement!.querySelectorAll('button')].map(
      ({textContent}) => textContent,
    ),
  );
/** Read with no retry: how the section starts is there from the first render. */
const isArchivedOpen = () =>
  archivedHeader.element().getAttribute('aria-expanded') === 'true';

const modal = page.getByRole('dialog');
const getModalBox = () => {
  const box = document.querySelector<HTMLElement>('dialog[open] .modal-box');
  if (!box) throw new Error('No modal is open');
  return box;
};
const modalButton = (name: string) =>
  modal.getByRole('button', {name, exact: true});
const expectModal = (title: string) =>
  expect.poll(() => readLines(getModalBox())[0]).toBe(title);
const expectNoModal = () => expect.element(modal).not.toBeInTheDocument();
const readModalButtons = () =>
  [...getModalBox().querySelectorAll('button')].map(
    ({textContent, title}) => textContent || title,
  );
const readFields = () =>
  [
    ...getModalBox().querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input, textarea',
    ),
  ].map(({value}) => value);
const titleField = modal.getByRole('textbox').first();
const secondField = modal.getByRole('textbox').nth(1);
const openEditProject = async () => {
  await button('Edit').click();
  await expectModal('Edit Project');
};
const openEditStep = async (title: string) => {
  await userEvent.click(getRowButton(title, EDIT_STEP));
  await expectModal('Edit Step');
};

// ─── States ────────────────────────────────────────────────────────────────

describe('states', () => {
  it('projects:ST-1 projects:A1 with no project, the page says so and offers New project', async () => {
    await openProjects({projects: [], steps: []});
    await expect
      .element(page.getByRole('heading', {name: 'No projects yet'}))
      .toBeVisible();
    await expect
      .element(page.getByText(/^A project is a goal and a path of small steps/))
      .toBeVisible();
    await expect
      .element(page.getByText('or ask Claude to draft one, steps included'))
      .toBeVisible();
    expect(findCards()).toHaveLength(0);
    await expectNoDetail();
    await button('New project').click();
    await expectModal('New Project');
  });

  it("projects:ST-2 projects:ST-2-1 projects:SEL-2 projects:SEL-2-1 desktop: the list beside the newest project's detail", async () => {
    await openProjects();
    await expectDetailOf(BIOMEDICAL);
    expect(findCards()).toHaveLength(4);
    const {right} = getCard(BIOMEDICAL).getBoundingClientRect();
    expect(detailTitle.element().getBoundingClientRect().left).toBeGreaterThan(
      right,
    );
  });

  it('projects:ST-2 projects:ST-2-2 projects:SEL-2-2 projects:A3 projects:A4 projects:DET-2 mobile: the list alone, then the detail alone, and back', async () => {
    await useMobileWidth();
    await openProjects();
    await expect.poll(findCards).toHaveLength(4);
    await expectNoDetail();

    await pickProject(PROTEIN);
    await expectDetailOf(PROTEIN);
    expect(findCards()).toHaveLength(0);
    const back = button('All projects');
    expect(back.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(
      detailTitle.element().getBoundingClientRect().top,
    );

    await back.click();
    await expect.poll(findCards).toHaveLength(4);
    await expectNoDetail();
  });

  it('projects:ST-3 projects:ST-3-1 projects:A1 projects:ARC-2 desktop: every project archived', async () => {
    await openProjects({projects: ALL_ARCHIVED_PROJECTS});
    expect(isArchivedOpen()).toBe(true);
    expect(findCards()).toHaveLength(0);
    await expect
      .element(page.getByRole('heading', {name: 'No active projects'}))
      .toBeVisible();
    // The header's, and the one where the detail would be
    await expect.element(button('New project').nth(1)).toBeVisible();
    await button('New project').nth(1).click();
    await expectModal('New Project');
  });

  it('projects:ST-3 projects:ST-3-2 mobile: every project archived', async () => {
    await useMobileWidth();
    await openProjects({projects: ALL_ARCHIVED_PROJECTS});
    expect(isArchivedOpen()).toBe(true);
    await expect.element(button('New project')).toBeVisible();
    await expect
      .element(page.getByRole('heading', {name: 'No active projects'}))
      .not.toBeInTheDocument();
  });

  it('projects:ST-4 projects:A19 with no plan this week, a warning links to the plan page and no step can go on the week', async () => {
    await openProjects({steps: UNSCHEDULED_STEPS, activePlanId: null});
    const warning = page.getByText(/^No plan for this week yet/);
    await expect.element(warning).toBeVisible();
    expect(warning.element().getBoundingClientRect().bottom).toBeLessThan(
      detailTitle.element().getBoundingClientRect().top,
    );
    await expect
      .element(page.getByRole('link', {name: 'Create plan'}))
      .toHaveAttribute('href', '/kanban/plans/new');
    for (const title of LECTURES.slice(2)) {
      expect(getRowButton(title, PUT_ON_WEEK).disabled).toBe(true);
    }
  });

  it('projects:ST-4 with a plan this week, no warning shows', async () => {
    await openProjects();
    await expectDetailOf(BIOMEDICAL);
    await expect
      .element(page.getByText(/^No plan for this week yet/))
      .not.toBeInTheDocument();
    expect(getRowButton(LECTURES[3], PUT_ON_WEEK).disabled).toBe(false);
  });
});

// ─── Header and list ───────────────────────────────────────────────────────

describe('header', () => {
  const header = page.getByRole('heading', {level: 1, name: 'Projects'});
  /** Whether New project stands on the title's line. */
  const isBesideTitle = () => {
    const title = header.element().getBoundingClientRect();
    return button('New project')
      .elements()
      .some(element => {
        const {top, bottom} = element.getBoundingClientRect();
        return top < title.bottom && bottom > title.top;
      });
  };

  it('projects:HD-1 projects:HD-1-1 projects:A1 desktop: the title, with New project at the right end', async () => {
    await openProjects();
    await expect.element(header).toBeVisible();
    await expect.element(button('New project')).toBeVisible();
    expect(isBesideTitle()).toBe(true);
    const {right} = button('New project').element().getBoundingClientRect();
    expect(DESKTOP_VIEWPORT.width - right).toBeLessThan(40);
    await button('New project').click();
    await expectModal('New Project');
  });

  it('projects:HD-1 projects:HD-1-1 desktop: no New project in the header before the first project', async () => {
    await openProjects({projects: [], steps: []});
    await expect.element(button('New project')).toBeVisible();
    expect(button('New project').elements()).toHaveLength(1);
    expect(isBesideTitle()).toBe(false);
  });

  it('projects:HD-1-2 projects:LIST-4 projects:A1 mobile: New project sits full width between the active projects and Archived', async () => {
    await useMobileWidth();
    await openProjects();
    await expect.element(button('New project')).toBeVisible();
    expect(button('New project').elements()).toHaveLength(1);
    expect(isBesideTitle()).toBe(false);
    const newProject = button('New project').element().getBoundingClientRect();
    const lastCard = getCard(SPANISH).getBoundingClientRect();
    expect(newProject.top).toBeGreaterThan(lastCard.bottom);
    expect(newProject.width).toBe(lastCard.width);
    expect(
      archivedHeader.element().getBoundingClientRect().top,
    ).toBeGreaterThan(newProject.bottom);
    await button('New project').click();
    await expectModal('New Project');
  });
});

describe('list', () => {
  /** How much of its track a card's bar fills, 0 to 1. */
  const readBarShare = (title: string) => {
    const track = getCard(title).querySelector<HTMLElement>('.rounded-full')!;
    const fill = track.firstElementChild!;
    return (
      fill.getBoundingClientRect().width / track.getBoundingClientRect().width
    );
  };

  it('projects:LIST-1 shows every active project in the order it gets them, and no archived one', async () => {
    await openProjects();
    await expect
      .poll(() => findCards().map(card => readLines(card)[0]))
      .toEqual([BIOMEDICAL, PROTEIN, FINANCE, SPANISH]);
  });

  it('projects:LIST-2 projects:LIST-2-1 projects:LIST-3 projects:LIST-3-1 projects:LIST-3-2 desktop: title, progress, bar, next step and this week', async () => {
    await openProjects();
    await expect
      .poll(() => readCard(BIOMEDICAL))
      .toEqual([BIOMEDICAL, '2/5', `Next: ${LECTURES[2]}`, '1 this week']);
    expect(readCard(PROTEIN)).toEqual([
      PROTEIN,
      '1/4',
      `Next: ${RENDER_STEP}`,
      '2 this week',
    ]);
    // Finance basics finished both of its steps this week: none is counted
    expect(readCard(FINANCE)).toEqual([FINANCE, '2/2', 'All steps done']);
    expect(readCard(SPANISH)).toEqual([SPANISH, '0/0', 'No steps yet']);
    await expect.poll(() => readBarShare(BIOMEDICAL)).toBeCloseTo(2 / 5, 1);
    await expect.poll(() => readBarShare(FINANCE)).toBeCloseTo(1, 1);
    expect(readBarShare(SPANISH)).toBe(0);
  });

  it('projects:LIST-2 projects:LIST-2-2 projects:LIST-3 projects:LIST-3-1 projects:LIST-3-2 mobile: title, progress, next step and a chevron', async () => {
    await useMobileWidth();
    await openProjects();
    await expect
      .poll(() => readCard(BIOMEDICAL))
      .toEqual([BIOMEDICAL, '2/5', `Next: ${LECTURES[2]}`]);
    expect(readCard(FINANCE)).toEqual([FINANCE, '2/2', 'All steps done']);
    expect(readCard(SPANISH)).toEqual([SPANISH, '0/0', 'No steps yet']);
    const shownIcons = [...getCard(BIOMEDICAL).querySelectorAll('svg')].filter(
      icon => icon.checkVisibility(),
    );
    expect(shownIcons).toHaveLength(1);
  });
});

describe('Archived', () => {
  it('projects:ARC-1 projects:ARC-2 projects:ARC-3 projects:A10 projects:R5 starts closed with its count, and opens to rows that offer only Unarchive', async () => {
    await openProjects();
    expect(isArchivedOpen()).toBe(false);
    await expect.element(archivedHeader).toHaveAccessibleName(/^Archived\s*1$/);
    expect(readArchivedRows()).toEqual([]);

    await archivedHeader.click();
    await expect.poll(readArchivedRows).toEqual([`${HOME_OFFICE} · 2/3`]);
    expect(readArchivedRowButtons()).toEqual(['Unarchive']);
    await userEvent.click(findShown(`${HOME_OFFICE} · 2/3`)[0]);
    await waitForCommit();
    await expectDetailOf(BIOMEDICAL);

    await archivedHeader.click();
    await expect.poll(readArchivedRows).toEqual([]);
  });

  it('projects:ARC-1 no section without an archived project', async () => {
    await openProjects({
      projects: SCENARIO_PROJECTS.filter(({isArchived}) => !isArchived),
    });
    await expectDetailOf(BIOMEDICAL);
    await expect.element(archivedHeader).not.toBeInTheDocument();
  });

  it('projects:ARC-2 archiving the last active project leaves a closed section closed', async () => {
    const {land} = await openProjects();
    expect(isArchivedOpen()).toBe(false);
    await land({projects: ALL_ARCHIVED_PROJECTS});
    await expect.element(archivedHeader).toHaveAccessibleName(/^Archived\s*5$/);
    await expect
      .element(archivedHeader)
      .toHaveAttribute('aria-expanded', 'false');
    expect(readArchivedRows()).toEqual([]);
  });

  it('projects:ARC-3 rows come in the order the page gets them', async () => {
    await openProjects({projects: ALL_ARCHIVED_PROJECTS});
    await expect
      .poll(readArchivedRows)
      .toEqual([
        `${BIOMEDICAL} · 2/5`,
        `${PROTEIN} · 1/4`,
        `${FINANCE} · 2/2`,
        `${SPANISH} · 0/0`,
        `${HOME_OFFICE} · 2/3`,
      ]);
  });
});

// ─── Detail ────────────────────────────────────────────────────────────────

describe('which project is selected', () => {
  it('projects:SEL-1 the address names it, and Back returns to the one before', async () => {
    await openProjects({}, PROTEIN_ID);
    await expectDetailOf(PROTEIN);
    await pickProject(FINANCE);
    await expectDetailOf(FINANCE);
    expect(readAddress()).toBe(addressOf(FINANCE_ID));
    window.history.back();
    await expectDetailOf(PROTEIN);
  });

  it('projects:SEL-2 projects:SEL-2-1 desktop: an archived or unknown project in the address falls back to the newest', async () => {
    await openProjects({}, HOME_OFFICE_ID);
    await expectDetailOf(BIOMEDICAL);
    window.history.pushState(null, '', addressOf('no-such-project'));
    await waitForCommit();
    await expectDetailOf(BIOMEDICAL);
  });

  it('projects:SEL-2 projects:SEL-2-2 mobile: an archived or unknown project in the address shows the list', async () => {
    await useMobileWidth();
    await openProjects({}, HOME_OFFICE_ID);
    await expect.poll(findCards).toHaveLength(4);
    await expectNoDetail();
    window.history.pushState(null, '', addressOf('no-such-project'));
    await waitForCommit();
    expect(findCards()).toHaveLength(4);
    await expectNoDetail();
  });

  it("projects:SEL-3 projects:SEL-4 projects:A3 desktop: a picked project's detail shows with no server call, and its card takes the frame", async () => {
    await openProjects();
    const shadowOf = (title: string) =>
      getComputedStyle(getCard(title)).boxShadow;
    // Nothing picked yet: the newest project is framed
    await expect.poll(() => shadowOf(BIOMEDICAL)).not.toBe(shadowOf(SPANISH));
    expect(shadowOf(PROTEIN)).toBe(shadowOf(SPANISH));

    await pickProject(PROTEIN);
    await expectDetailOf(PROTEIN);
    await userEvent.hover(detailTitle);
    await expect.poll(() => shadowOf(BIOMEDICAL)).toBe(shadowOf(SPANISH));
    expect(shadowOf(PROTEIN)).not.toBe(shadowOf(SPANISH));
  });
});

describe('the project', () => {
  it('projects:DET-1 projects:A5 opens with its title, goal, progress and Edit', async () => {
    await openProjects();
    await expectDetailOf(BIOMEDICAL);
    await expect
      .element(page.getByText(getProject(BIOMEDICAL_ID).goal!))
      .toBeVisible();
    await expect.element(page.getByText('2 of 5 steps')).toBeVisible();
    const track = page
      .getByText('2 of 5 steps')
      .element()
      .querySelector('.rounded-full')!;
    await expect
      .poll(
        () =>
          track.firstElementChild!.getBoundingClientRect().width /
          track.getBoundingClientRect().width,
      )
      .toBeCloseTo(2 / 5, 1);
    await openEditProject();
  });

  it('projects:DET-1 shows no goal when it has none', async () => {
    await openProjects({
      projects: patchProjects(BIOMEDICAL_ID, {goal: null}),
    });
    await expectDetailOf(BIOMEDICAL);
    expect(detailTitle.element().parentElement!.querySelector('p')).toBeNull();
  });

  it('projects:DET-2 desktop has no All projects', async () => {
    await openProjects();
    await expectDetailOf(BIOMEDICAL);
    await expect.element(button('All projects')).not.toBeInTheDocument();
  });

  it('projects:DET-3 a project whose every step is done has a notice with Archive, until a step is added', async () => {
    const {land} = await openProjects({}, FINANCE_ID);
    const notice = page.getByText(/^Add the next steps below, or archive/);
    await expect.element(notice).toBeVisible();
    expect(notice.element().getBoundingClientRect().bottom).toBeLessThan(
      findRows()[0].getBoundingClientRect().top,
    );
    // What the notice says, then its one button
    const noticeBox = notice.element().parentElement!.parentElement!;
    expect(readLines(noticeBox)).toEqual([
      'All steps done',
      "Add the next steps below, or archive the project when you're finished.",
      'Archive',
    ]);
    expect(noticeBox.querySelectorAll('button')).toHaveLength(1);

    await land({
      steps: [
        ...SCENARIO_STEPS,
        {
          ...getStep(SEARCH_STEP),
          id: 'next-step',
          projectId: FINANCE_ID,
          instanceIndex: 3,
        },
      ],
    });
    await expect.element(notice).not.toBeInTheDocument();
    await expect.element(button('Archive')).not.toBeInTheDocument();
  });

  it('projects:DET-3 projects:DET-4 projects:A11 a project with no steps offers the first one, with no notice and no Add step', async () => {
    await openProjects({}, SPANISH_ID);
    await expect
      .element(page.getByRole('heading', {name: 'No steps yet'}))
      .toBeVisible();
    await expect.element(button('Archive')).not.toBeInTheDocument();
    await expect.element(button('Add step')).not.toBeInTheDocument();
    await button('Add the first step').click();
    await expectModal('Add Step');
  });

  it('projects:DET-5 projects:A11 Add step sits under the path', async () => {
    await openProjects();
    await expect.element(button('Add step')).toBeVisible();
    expect(
      button('Add step').element().getBoundingClientRect().top,
    ).toBeGreaterThan(getRow(LECTURES[4]).getBoundingClientRect().bottom);
    await button('Add step').click();
    await expectModal('Add Step');
  });
});

describe('path', () => {
  it('projects:PATH-1 done steps by when they were finished, then the rest by number', async () => {
    const stepOf = (instanceIndex: number, doneOn?: number): TaskItem => ({
      ...getStep(LECTURES[3]),
      id: `step-${instanceIndex}`,
      title: `Unit ${instanceIndex}`,
      instanceIndex,
      ...(doneOn && {
        status: TaskStatus.DONE,
        doneAt: new Date(2026, 9, doneOn, 18),
      }),
    });
    await openProjects({
      steps: [stepOf(5), stepOf(4, 5), stepOf(3), stepOf(2, 5), stepOf(1, 6)],
    });
    await expect
      .poll(readPath)
      .toEqual(['2 Unit 2', '4 Unit 4', '1 Unit 1', '3 Unit 3', '5 Unit 5']);
  });

  it('projects:PATH-2 projects:PATH-2-1 projects:PATH-3 projects:PATH-4 projects:PATH-4-1 projects:PATH-4-3 projects:PATH-5 projects:R3 projects:R11 desktop: what each row shows', async () => {
    await openProjects(
      {steps: patchSteps(FETCH_STEP, {description: 'Now locked'})},
      PROTEIN_ID,
    );
    await expect.poll(readPath).toHaveLength(4);
    // Done: dimmed, the day it was finished, no description and no button
    expect(readRow(FETCH_STEP)).toEqual(['1', FETCH_STEP, 'Thu, Oct 1']);
    expect(getRow(FETCH_STEP).querySelectorAll('svg')).toHaveLength(1);
    expect(readRowButtons(FETCH_STEP)).toEqual([]);
    const colorOf = (title: string) =>
      getComputedStyle(findShown(title, getRow(title))[0]).color;
    expect(colorOf(FETCH_STEP)).not.toBe(colorOf(COLOR_STEP));
    // In Todo, in the backlog, upcoming
    expect(readRow(RENDER_STEP)).toEqual([
      '2',
      RENDER_STEP,
      getStep(RENDER_STEP).description,
      'This week · todo',
    ]);
    expect(readRowButtons(RENDER_STEP)).toEqual([EDIT_STEP]);
    expect(readRow(COLOR_STEP).slice(0, 3)).toEqual([
      '3',
      COLOR_STEP,
      'This week · backlog',
    ]);
    expect(readRowButtons(COLOR_STEP)).toEqual([TAKE_OFF_WEEK, EDIT_STEP]);
    const upcoming = readRow(SEARCH_STEP);
    expect(upcoming.slice(0, 3)).toEqual([
      '4',
      SEARCH_STEP,
      SEARCH_DESCRIPTION,
    ]);
    expect(upcoming.slice(3).join('')).toMatch(/^S·2This week$/);
    expect(readRowButtons(SEARCH_STEP)).toEqual([PUT_ON_WEEK, EDIT_STEP]);
    // Only this week's rows are tinted
    expect(
      [FETCH_STEP, RENDER_STEP, COLOR_STEP, SEARCH_STEP].map(isTinted),
    ).toEqual([false, true, true, false]);
  });

  it('projects:PATH-2 projects:PATH-2-2 projects:PATH-3 projects:PATH-4-1 projects:PATH-4-3 mobile: what each row shows', async () => {
    await useMobileWidth();
    await openProjects({}, PROTEIN_ID);
    await expect.poll(readPath).toHaveLength(4);
    expect(readRow(FETCH_STEP)).toEqual(['1', FETCH_STEP, 'Thu, Oct 1']);
    expect(readRow(RENDER_STEP)).toEqual(['2', RENDER_STEP, 'todo']);
    expect(readRow(COLOR_STEP)).toEqual(['3', COLOR_STEP, 'backlog']);
    expect(readRow(SEARCH_STEP)).toEqual(['4', SEARCH_STEP, 'Week']);
  });

  it("projects:PATH-4-2 projects:PATH-5 projects:R11 desktop: steps still on last week's plan", async () => {
    await openProjects({activePlanId: null}, PROTEIN_ID);
    await expect.poll(readPath).toHaveLength(4);
    expect(readRow(RENDER_STEP).at(-1)).toBe('Last week · todo');
    expect(readRow(COLOR_STEP).at(-1)).toBe('Last week · backlog');
    for (const title of [RENDER_STEP, COLOR_STEP]) {
      expect(readRowButtons(title)).toEqual([EDIT_STEP]);
      expect(isTinted(title)).toBe(false);
    }
  });

  it("projects:PATH-4-2 mobile: steps still on last week's plan", async () => {
    await useMobileWidth();
    await openProjects({activePlanId: null}, PROTEIN_ID);
    await expect.poll(readPath).toHaveLength(4);
    expect(readRow(RENDER_STEP)).toEqual(['2', RENDER_STEP, 'Last week']);
    expect(readRow(COLOR_STEP)).toEqual(['3', COLOR_STEP, 'Last week']);
  });
});

// ─── Modals ────────────────────────────────────────────────────────────────

describe('project modal', () => {
  it('projects:PM-1 New Project: what a project is, a title and an optional goal', async () => {
    await openProjects();
    await button('New project').click();
    await expectModal('New Project');
    expect(getModalBox().innerText).toContain(
      'Projects are a goal plus ordered steps',
    );
    expect(getModalBox().innerText).toMatch(/Title \*/);
    expect(getModalBox().innerText).toMatch(/Goal \(optional\)/);
    expect(readFields()).toEqual(['', '']);
    expect(readModalButtons()).toEqual(['Cancel', 'Cancel', 'Create project']);
  });

  it('projects:PM-2 projects:R9 Edit Project: its own title and goal, Save changes and Archive, and no delete', async () => {
    await openProjects();
    await openEditProject();
    expect(readFields()).toEqual([BIOMEDICAL, getProject(BIOMEDICAL_ID).goal]);
    expect(readModalButtons()).toEqual([
      'Cancel',
      'Archive',
      'Cancel',
      'Save changes',
    ]);
  });

  it('projects:PM-3 projects:PM-3-1 projects:PM-3-2 projects:A7 Archive asks first: Keep goes back, Archive archives', async () => {
    vi.mocked(archiveProjectAction).mockResolvedValue({
      data: getProject(PROTEIN_ID),
    });
    await openProjects({}, PROTEIN_ID);
    await openEditProject();
    await modalButton('Archive').click();
    await expect.element(modal.getByText(`Archive ${PROTEIN}?`)).toBeVisible();
    await expect
      .element(modal.getByText(/its unfinished steps leave this week/))
      .toBeVisible();
    expect(readModalButtons()).toEqual(['Cancel', 'Keep', 'Archive']);
    expect(archiveProjectAction).not.toHaveBeenCalled();

    await modalButton('Keep').click();
    await expect.element(modalButton('Save changes')).toBeVisible();
    expect(archiveProjectAction).not.toHaveBeenCalled();

    await modalButton('Archive').click();
    await modalButton('Archive').click();
    await expect
      .poll(() => vi.mocked(archiveProjectAction).mock.calls)
      .toEqual([[PROTEIN_ID]]);
  });
});

describe('step modal', () => {
  /** The picked size: the one pill drawn unlike the other four. */
  const readPickedSize = () => {
    const pills = [
      ...getModalBox().querySelectorAll<HTMLElement>('button'),
    ].filter(({textContent}) => /^(XS|S|M|L|XL)\d+$/.test(textContent ?? ''));
    const colors = pills.map(pill => getComputedStyle(pill).color);
    const [picked] = pills.filter(
      (_, index) =>
        colors.filter(color => color === colors[index]).length === 1,
    );
    return picked?.textContent?.replace(/\d+$/, '');
  };
  const pickSize = (size: TaskSize, label: string) =>
    modal
      .getByRole('button', {name: new RegExp(`^${label}\\s*\\d+$`)})
      .click()
      .then(() => size);

  it('projects:SM-1 projects:SM-4 Add Step: the project, the number it will have, its fields, and size S', async () => {
    await openProjects();
    await button('Add step').click();
    await expectModal('Add Step');
    const text = getModalBox().innerText;
    expect(text).toContain(`${BIOMEDICAL} · becomes step 6`);
    expect(text).toMatch(/Title \*/);
    expect(text).toMatch(/Description \(optional\)/);
    expect(text).toContain('~2 hours of effort');
    expect(readFields()).toEqual(['', '']);
    expect(readPickedSize()).toBe('S');
    await expect.element(modalButton('Add step')).toBeVisible();
    await expect.element(modalButton('Delete step')).not.toBeInTheDocument();
  });

  it('projects:SM-4 the hours follow the picked size, and L and XL suggest splitting', async () => {
    await openProjects();
    await button('Add step').click();
    await expectModal('Add Step');
    const nudge = 'Consider splitting into smaller steps';
    for (const [size, label, hours, isSplit] of [
      [TaskSize.MEDIUM, 'M', 3, false],
      [TaskSize.LARGE, 'L', 5, true],
      [TaskSize.EXTRA_LARGE, 'XL', 8, true],
    ] as const) {
      await pickSize(size, label);
      await expect
        .element(modal.getByText(`~${hours} hours of effort`))
        .toBeVisible();
      expect(getModalBox().innerText.includes(nudge)).toBe(isSplit);
    }
  });

  it('projects:SM-2 projects:A13 Edit Step: its own fields and number, Save changes and Delete step', async () => {
    await openProjects({}, PROTEIN_ID);
    await expectDetailOf(PROTEIN);
    await openEditStep(SEARCH_STEP);
    expect(getModalBox().innerText).toContain(`${PROTEIN} · step 4`);
    expect(readFields()).toEqual([SEARCH_STEP, SEARCH_DESCRIPTION]);
    await expect.poll(readPickedSize).toBe('S');
    await expect.element(modalButton('Save changes')).toBeVisible();
    await expect.element(modalButton('Delete step')).toBeVisible();
  });

  it('projects:SM-3 projects:A15 projects:MOD-4 Delete step takes two presses, then the modal waits for the new data and closes onto a path without the step', async () => {
    vi.mocked(deleteProjectStepAction).mockResolvedValue({
      data: getStep(SEARCH_STEP),
    });
    const {land} = await openProjects({}, PROTEIN_ID);
    await expectDetailOf(PROTEIN);
    await openEditStep(SEARCH_STEP);
    await modalButton('Delete step').click();
    await expect.element(modalButton('Delete step?')).toBeVisible();
    expect(deleteProjectStepAction).not.toHaveBeenCalled();
    await modalButton('Delete step?').click();
    await expect
      .poll(() => vi.mocked(deleteProjectStepAction).mock.calls)
      .toEqual([[getStep(SEARCH_STEP).id]]);
    await waitForCommit();
    await expectModal('Edit Step');

    await land({
      steps: SCENARIO_STEPS.filter(({title}) => title !== SEARCH_STEP),
    });
    await expectNoModal();
    expect(findRow(SEARCH_STEP)).toBeUndefined();
  });
});

describe('both modals', () => {
  const openAddStep = async () => {
    await button('Add step').click();
    await expectModal('Add Step');
  };

  it('projects:MOD-1 projects:MOD-1-1 desktop: in the middle of the window', async () => {
    await openProjects();
    for (const open of [openEditProject, openAddStep]) {
      await open();
      await expect
        .poll(() => {
          const {top, bottom, left, right} =
            getModalBox().getBoundingClientRect();
          return [
            Math.abs(top - (window.innerHeight - bottom)) < 2,
            Math.abs(left - (window.innerWidth - right)) < 2,
            top > 0,
          ];
        })
        .toEqual([true, true, true]);
      await userEvent.keyboard('{Escape}');
      await expectNoModal();
    }
  });

  it('projects:MOD-1 projects:MOD-1-2 mobile: a sheet from the bottom', async () => {
    await useMobileWidth();
    await openProjects({}, BIOMEDICAL_ID);
    for (const open of [openEditProject, openAddStep]) {
      await open();
      await expect
        .poll(() => {
          const {top, bottom, width} = getModalBox().getBoundingClientRect();
          return [
            Math.abs(window.innerHeight - bottom) < 2,
            width === window.innerWidth,
            top > 0,
          ];
        })
        .toEqual([true, true, true]);
      await userEvent.keyboard('{Escape}');
      await expectNoModal();
    }
  });

  it('projects:MOD-2 projects:A20 closes unsaved by its close button, Cancel or Esc, and never by a press outside', async () => {
    await openProjects();
    for (const open of [openEditProject, openAddStep]) {
      for (const close of [
        () => modalButton('Cancel').first().click(),
        () => modalButton('Cancel').nth(1).click(),
        () => userEvent.keyboard('{Escape}'),
      ]) {
        await open();
        await titleField.fill('Typed so far');
        await userEvent.click(document.querySelector('dialog[open]')!, {
          position: {x: 8, y: 8},
        });
        await waitForCommit();
        expect(readFields()[0]).toBe('Typed so far');
        await close();
        await expectNoModal();
      }
    }
    expect(updateProjectAction).not.toHaveBeenCalled();
    expect(addProjectStepAction).not.toHaveBeenCalled();
    // What was typed is gone with the modal
    await openAddStep();
    expect(readFields()).toEqual(['', '']);
  });

  it('projects:MOD-3 projects:R1 no save while the title is empty or only spaces', async () => {
    await openProjects();
    for (const [open, save] of [
      [openEditProject, 'Save changes'],
      [openAddStep, 'Add step'],
    ] as const) {
      await open();
      for (const title of ['', '   ']) {
        await titleField.fill(title);
        await expect.element(modalButton(save)).toBeDisabled();
      }
      await titleField.fill('A title');
      await expect.element(modalButton(save)).toBeEnabled();
      await userEvent.keyboard('{Escape}');
      await expectNoModal();
    }
  });

  it('projects:MOD-4 projects:A6 a saved project: the modal waits for the new data, then closes onto it', async () => {
    const saved = {title: 'Cell biology', goal: null};
    vi.mocked(updateProjectAction).mockResolvedValue({
      data: {...getProject(BIOMEDICAL_ID), ...saved},
    });
    const {land} = await openProjects();
    await openEditProject();
    await titleField.fill('Cell biology');
    await secondField.fill('');
    await modalButton('Save changes').click();
    await expect
      .poll(() => vi.mocked(updateProjectAction).mock.calls)
      .toEqual([[BIOMEDICAL_ID, {title: 'Cell biology', goal: ''}]]);
    // The server has answered, and the page still holds the old title
    await waitForCommit();
    await expectModal('Edit Project');

    await land({projects: patchProjects(BIOMEDICAL_ID, saved)});
    await expectNoModal();
    await expectDetailOf('Cell biology');
    expect(readCard('Cell biology')[0]).toBe('Cell biology');
    expect(detailTitle.element().parentElement!.querySelector('p')).toBeNull();
  });

  it('projects:MOD-4 projects:A12 an added step: the modal waits for the new data, then closes onto it', async () => {
    const added: TaskItem = {
      ...getStep(LECTURES[4]),
      id: 'lecture-6',
      title: 'Lecture 6 — Genetics II',
      instanceIndex: 6,
    };
    vi.mocked(addProjectStepAction).mockResolvedValue({data: added});
    const {land} = await openProjects();
    await openAddStep();
    await titleField.fill(added.title);
    await secondField.fill('Notes');
    await modalButton('Add step').click();
    await expect
      .poll(() => vi.mocked(addProjectStepAction).mock.calls)
      .toEqual([
        [
          BIOMEDICAL_ID,
          {title: added.title, description: 'Notes', size: TaskSize.SMALL},
        ],
      ]);
    await waitForCommit();
    await expectModal('Add Step');

    await land({steps: [...SCENARIO_STEPS, added]});
    await expectNoModal();
    expect(readPath().at(-1)).toBe(`6 ${added.title}`);
    expect(readRowButtons(added.title)).toContain(PUT_ON_WEEK);
  });

  it('projects:A14 a saved step shows its new fields', async () => {
    const saved = {title: 'Search by ID', description: 'Any entry'};
    vi.mocked(updateProjectStepAction).mockResolvedValue({
      data: {...getStep(SEARCH_STEP), ...saved},
    });
    const {land} = await openProjects({}, PROTEIN_ID);
    await expectDetailOf(PROTEIN);
    await openEditStep(SEARCH_STEP);
    await titleField.fill(saved.title);
    await secondField.fill(saved.description);
    await modalButton('Save changes').click();
    await expect
      .poll(() => vi.mocked(updateProjectStepAction).mock.calls)
      .toEqual([[getStep(SEARCH_STEP).id, {...saved, size: TaskSize.SMALL}]]);
    await land({steps: patchSteps(SEARCH_STEP, saved)});
    await expectNoModal();
    expect(readRow(saved.title).slice(0, 3)).toEqual([
      '4',
      saved.title,
      saved.description,
    ]);
  });

  it('projects:MOD-5 projects:R2 a refusal keeps the modal open with what was typed, and says why', async () => {
    vi.mocked(addProjectStepAction).mockResolvedValue(
      refusal('A project holds at most 50 steps'),
    );
    await openProjects();
    await openAddStep();
    await titleField.fill('One too many');
    await modalButton('Add step').click();
    await expect
      .element(modal.getByText('A project holds at most 50 steps'))
      .toBeVisible();
    expect(readFields()[0]).toBe('One too many');
    await expect.element(modalButton('Add step')).toBeEnabled();
  });

  it("projects:MOD-5 a server that can't be reached keeps the modal open with what was typed, and the save can be tried again", async () => {
    vi.mocked(updateProjectAction).mockRejectedValue(new Error('offline'));
    await openProjects();
    await openEditProject();
    await titleField.fill('Cell biology');
    await modalButton('Save changes').click();
    await expect
      .element(modal.getByText('Something went wrong, please try again.'))
      .toBeVisible();
    expect(readFields()[0]).toBe('Cell biology');
    await modalButton('Save changes').click();
    await expect
      .poll(() => vi.mocked(updateProjectAction).mock.calls)
      .toHaveLength(2);
  });
});

// ─── Creating, archiving and unarchiving ───────────────────────────────────

describe('a project that comes or goes', () => {
  const NEW_PROJECT: ProjectItem = {
    ...getProject(BIOMEDICAL_ID),
    id: 'new-project',
    title: 'Learn to sail',
    goal: null,
  };
  const withNewProject = {projects: [NEW_PROJECT, ...SCENARIO_PROJECTS]};
  const withArchived = (projectId: string) => ({
    projects: patchProjects(projectId, {isArchived: true}),
  });

  const createNewProject = async () => {
    vi.mocked(createProjectAction).mockResolvedValue({
      data: {...NEW_PROJECT, steps: []},
    });
    const {land} = await openProjects();
    await button('New project').click();
    await expectModal('New Project');
    await titleField.fill(NEW_PROJECT.title);
    await modalButton('Create project').click();
    await expect
      .poll(() => vi.mocked(createProjectAction).mock.calls)
      .toEqual([[{title: NEW_PROJECT.title, goal: ''}]]);
    await waitForCommit();
    await expectModal('New Project');
    await land(withNewProject);
    await expectNoModal();
    await expectDetailOf(NEW_PROJECT.title);
    await expect.element(button('Add the first step')).toBeVisible();
  };

  it('projects:A2 projects:MOD-4 desktop: a new project is on top of the list and selected, with no steps', async () => {
    await createNewProject();
    expect(readLines(findCards()[0])[0]).toBe(NEW_PROJECT.title);
  });

  it("projects:A2 mobile: a new project's detail opens in the list's place", async () => {
    await useMobileWidth();
    await createNewProject();
    expect(findCards()).toHaveLength(0);
  });

  it('projects:A7 projects:MOD-4 projects:CH-3 projects:CH-3-1 desktop: archived from the modal, the newest active project is selected', async () => {
    vi.mocked(archiveProjectAction).mockResolvedValue({
      data: getProject(PROTEIN_ID),
    });
    const {land} = await openProjects({}, PROTEIN_ID);
    await expectDetailOf(PROTEIN);
    await openEditProject();
    await modalButton('Archive').click();
    await modalButton('Archive').click();
    await waitForCommit();
    await expect.element(modal.getByText(`Archive ${PROTEIN}?`)).toBeVisible();

    await land(withArchived(PROTEIN_ID));
    await expectNoModal();
    await expectDetailOf(BIOMEDICAL);
    expect(readAddress()).toBe(addressOf());
    expect(findCards()).toHaveLength(3);
    await expect.element(archivedHeader).toHaveAccessibleName(/^Archived\s*2$/);
  });

  it('projects:A8 projects:CH-3-2 projects:CH-4 mobile: archived from the notice in one press, which waits for the new data, then the list shows', async () => {
    await useMobileWidth();
    vi.mocked(archiveProjectAction).mockResolvedValue({
      data: getProject(FINANCE_ID),
    });
    const {land} = await openProjects({}, FINANCE_ID);
    await expectDetailOf(FINANCE);
    await button('Archive').click();
    await expect
      .poll(() => vi.mocked(archiveProjectAction).mock.calls)
      .toEqual([[FINANCE_ID]]);
    await waitForCommit();
    await expect.element(button('Archive')).toBeDisabled();

    await land(withArchived(FINANCE_ID));
    await expect.poll(findCards).toHaveLength(3);
    await expectNoDetail();
    expect(readAddress()).toBe(addressOf());
  });

  const unarchiveHomeOffice = async () => {
    vi.mocked(unarchiveProjectAction).mockResolvedValue({
      data: getProject(HOME_OFFICE_ID),
    });
    const {land} = await openProjects();
    await archivedHeader.click();
    await button('Unarchive').click();
    await expect
      .poll(() => vi.mocked(unarchiveProjectAction).mock.calls)
      .toEqual([[HOME_OFFICE_ID]]);
    await waitForCommit();
    await expect.element(button('Unarchive')).toBeDisabled();
    await land({projects: patchProjects(HOME_OFFICE_ID, {isArchived: false})});
    await expectDetailOf(HOME_OFFICE);
    await expect.element(archivedHeader).not.toBeInTheDocument();
  };

  it('projects:A9 projects:CH-4 desktop: Unarchive waits for the new data, then the project is back in the list and selected', async () => {
    await unarchiveHomeOffice();
    expect(readCard(HOME_OFFICE)[0]).toBe(HOME_OFFICE);
  });

  it("projects:A9 mobile: an unarchived project's detail opens in the list's place", async () => {
    await useMobileWidth();
    await unarchiveHomeOffice();
    expect(findCards()).toHaveLength(0);
  });

  it('projects:CH-4 when the server refuses, nothing moves and the button can be pressed again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(archiveProjectAction).mockResolvedValue(refusal('Not found'));
    vi.mocked(unarchiveProjectAction).mockResolvedValue(refusal('Not found'));
    await openProjects({}, FINANCE_ID);
    await expectDetailOf(FINANCE);
    await archivedHeader.click();
    for (const [name, action] of [
      ['Archive', archiveProjectAction],
      ['Unarchive', unarchiveProjectAction],
    ] as const) {
      await button(name).click();
      await expect.poll(() => vi.mocked(action).mock.calls).toHaveLength(1);
      await expect.element(button(name)).toBeEnabled();
    }
    await waitForCommit();
    await expectDetailOf(FINANCE);
    expect(readAddress()).toBe(addressOf(FINANCE_ID));
    expect(findCards()).toHaveLength(4);
  });
});

// ─── Changes that show at once ─────────────────────────────────────────────

describe('the week and the order of the steps', () => {
  /** An action the test answers by hand. */
  const holdAnswer = <Result,>() => {
    let answer: (result: Result) => void = () => undefined;
    const promise = new Promise<Result>(resolve => {
      answer = resolve;
    });
    return {promise, answer: (result: Result) => answer(result)};
  };
  type StepResult = Awaited<ReturnType<typeof scheduleProjectStepAction>>;
  type MoveResult = Awaited<ReturnType<typeof moveProjectStepAction>>;
  const dragRowOf = (title: string) =>
    `[data-rfd-draggable-id="${getStep(title).id}"]`;

  it('projects:A17 projects:CH-1 projects:CH-2 + This week shows before the server answers, and is undone by a refusal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const {promise, answer} = holdAnswer<StepResult>();
    vi.mocked(scheduleProjectStepAction).mockReturnValue(promise);
    await openProjects({}, PROTEIN_ID);
    await expectDetailOf(PROTEIN);
    await userEvent.click(getRowButton(SEARCH_STEP, PUT_ON_WEEK));
    await expect
      .poll(() => readRow(SEARCH_STEP).at(-1))
      .toBe('This week · backlog');
    expect(readCard(PROTEIN).at(-1)).toBe('3 this week');
    expect(vi.mocked(scheduleProjectStepAction).mock.calls).toEqual([
      [getStep(SEARCH_STEP).id],
    ]);

    answer(refusal('Step not found'));
    await expect
      .poll(() => findRowButton(SEARCH_STEP, PUT_ON_WEEK))
      .toBeDefined();
    expect(readCard(PROTEIN).at(-1)).toBe('2 this week');
  });

  it('projects:A18 projects:CH-1 projects:CH-2 × shows before the server answers, and is undone by a refusal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const {promise, answer} = holdAnswer<StepResult>();
    vi.mocked(unscheduleProjectStepAction).mockReturnValue(promise);
    await openProjects({}, PROTEIN_ID);
    await expectDetailOf(PROTEIN);
    const path = readPath();
    await userEvent.click(getRowButton(COLOR_STEP, TAKE_OFF_WEEK));
    await expect
      .poll(() => findRowButton(COLOR_STEP, PUT_ON_WEEK))
      .toBeDefined();
    expect(readPath()).toEqual(path);
    expect(readCard(PROTEIN).at(-1)).toBe('1 this week');
    expect(vi.mocked(unscheduleProjectStepAction).mock.calls).toEqual([
      [getStep(COLOR_STEP).id],
    ]);

    answer(refusal('Step not found'));
    await expect
      .poll(() => findRowButton(COLOR_STEP, TAKE_OFF_WEEK))
      .toBeDefined();
    expect(readCard(PROTEIN).at(-1)).toBe('2 this week');
  });

  /** How long a dropped row takes to settle, with room to spare. */
  const DROP_MS = 500;
  const PROTEIN_PATH = [
    `1 ${FETCH_STEP}`,
    `2 ${RENDER_STEP}`,
    `3 ${COLOR_STEP}`,
    `4 ${SEARCH_STEP}`,
  ];
  const REORDERED_PATH = [
    `1 ${FETCH_STEP}`,
    `2 ${SEARCH_STEP}`,
    `3 ${RENDER_STEP}`,
    `4 ${COLOR_STEP}`,
  ];

  it('projects:A16 projects:CH-1 projects:CH-2 a row dragged with the mouse stays where it was dropped, renumbered, and is undone by a refusal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const {promise, answer} = holdAnswer<MoveResult>();
    vi.mocked(moveProjectStepAction).mockReturnValue(promise);
    await openProjects({}, PROTEIN_ID);
    await expect.poll(readPath).toEqual(PROTEIN_PATH);
    await commands.dragWithMouse(
      dragRowOf(SEARCH_STEP),
      dragRowOf(RENDER_STEP),
    );
    await expect.poll(readPath).toEqual(REORDERED_PATH);
    expect(readCard(PROTEIN)).toContain(`Next: ${SEARCH_STEP}`);
    expect(vi.mocked(moveProjectStepAction).mock.calls).toEqual([
      [
        PROTEIN_ID,
        {
          stepId: getStep(SEARCH_STEP).id,
          beforeStepId: getStep(RENDER_STEP).id,
        },
      ],
    ]);

    answer(refusal('Step not found'));
    await expect.poll(readPath).toEqual(PROTEIN_PATH);
  });

  it('projects:A16 mobile: a finger drags a row once it has held it, and a swipe moves nothing', async () => {
    await useMobileWidth();
    const {promise, answer} = holdAnswer<MoveResult>();
    vi.mocked(moveProjectStepAction).mockReturnValue(promise);
    await openProjects({}, PROTEIN_ID);
    await expect.poll(readPath).toEqual(PROTEIN_PATH);
    await commands.dragWithFinger(
      dragRowOf(SEARCH_STEP),
      dragRowOf(RENDER_STEP),
      0,
    );
    await sleep(DROP_MS);
    expect(readPath()).toEqual(PROTEIN_PATH);
    expect(moveProjectStepAction).not.toHaveBeenCalled();

    await commands.dragWithFinger(
      dragRowOf(SEARCH_STEP),
      dragRowOf(RENDER_STEP),
      300,
    );
    await expect.poll(readPath).toEqual(REORDERED_PATH);
    answer(refusal('Step not found'));
  });

  it("projects:R3 a done step's row can't be dragged, and a row dropped on it lands after it", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const {promise, answer} = holdAnswer<MoveResult>();
    vi.mocked(moveProjectStepAction).mockReturnValue(promise);
    await openProjects({}, PROTEIN_ID);
    await expect.poll(readPath).toEqual(PROTEIN_PATH);
    // A done row has no id of its own to drag it by
    getRow(FETCH_STEP).id = 'done-row';
    await commands.dragWithMouse('#done-row', dragRowOf(COLOR_STEP));
    await sleep(DROP_MS);
    expect(readPath()).toEqual(PROTEIN_PATH);
    expect(moveProjectStepAction).not.toHaveBeenCalled();

    await commands.dragWithMouse(dragRowOf(SEARCH_STEP), '#done-row');
    await expect.poll(readPath).toEqual(REORDERED_PATH);
    expect(vi.mocked(moveProjectStepAction).mock.calls[0][1]).toEqual({
      stepId: getStep(SEARCH_STEP).id,
      beforeStepId: getStep(RENDER_STEP).id,
    });
    answer(refusal('Step not found'));
  });
});
