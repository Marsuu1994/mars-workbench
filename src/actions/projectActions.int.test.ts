// Spec: design/specs/projects.md
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {revalidatePath} from 'next/cache';
import {getCurrentUserId} from '@/lib/auth/getCurrentUserId';
import {TaskSize, TaskType} from '@/utils/enums';
import {
  createProjectWithSteps,
  createWeek,
  newHabit,
  newUserId,
} from '../../test/factories';
import {MOMENTS, freezeTime} from '../../test/time';
import * as projectActions from './projectActions';

const {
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
} = projectActions;

// An action's two edges outside the database: who is signed in, and which
// pages Next reloads once the action returns
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}));
vi.mock('@/lib/auth/getCurrentUserId', () => ({getCurrentUserId: vi.fn()}));

const PROJECTS_PAGE = ['/kanban/projects'];
const BOARD_PAGE = ['/kanban'];
const BLANK_TITLES = ['', '   '];

let userId: string;

beforeEach(() => {
  userId = newUserId();
  vi.mocked(getCurrentUserId).mockResolvedValue(userId);
  freezeTime(MOMENTS.WEDNESDAY_NOON);
});

const createCourse = () =>
  createProjectWithSteps(userId, 'Course', ['Unit 1', 'Unit 2']);

/** The pages an action reloaded; the action has to have saved. */
const readReloads = async (action: Promise<{error?: unknown}>) => {
  const {error} = await action;
  expect(error).toBeUndefined();
  const {calls} = vi.mocked(revalidatePath).mock;
  const pages = [...calls];
  vi.mocked(revalidatePath).mockClear();
  return pages;
};

describe('what a change reloads', () => {
  beforeEach(() => {
    vi.mocked(revalidatePath).mockClear();
  });

  it("projects:MOD-4 a change to a project's own fields, a new step and an unarchive reload the Projects page", async () => {
    const course = await createCourse();
    const actions = [
      () => createProjectAction({title: 'Book'}),
      () => updateProjectAction(course.id, {title: 'Spanish'}),
      () =>
        addProjectStepAction(course.id, {title: 'Quiz', size: TaskSize.SMALL}),
      () => unarchiveProjectAction(course.id),
    ];
    for (const action of actions) {
      expect(await readReloads(action())).toEqual([PROJECTS_PAGE]);
    }
  });

  it('projects:A7 projects:A14 projects:A15 projects:A16 projects:A17 projects:A18 a change that can reach the board reloads it too', async () => {
    const course = await createCourse();
    const [unitOne, unitTwo] = course.steps;
    await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
    });
    const actions = [
      () => scheduleProjectStepAction(unitOne.id),
      () => unscheduleProjectStepAction(unitOne.id),
      () => updateProjectStepAction(unitOne.id, {title: 'Unit one'}),
      () =>
        moveProjectStepAction(course.id, {
          stepId: unitTwo.id,
          beforeStepId: unitOne.id,
        }),
      () => deleteProjectStepAction(unitOne.id),
      () => archiveProjectAction(course.id),
    ];
    for (const action of actions) {
      expect(await readReloads(action())).toEqual([PROJECTS_PAGE, BOARD_PAGE]);
    }
  });
});

describe('what the server refuses', () => {
  it('projects:R1 a project or a step whose title is empty or only spaces', async () => {
    const course = await createCourse();
    const titleError = {error: {fieldErrors: {title: [expect.any(String)]}}};
    for (const title of BLANK_TITLES) {
      const results = [
        await createProjectAction({title}),
        await updateProjectAction(course.id, {title}),
        await addProjectStepAction(course.id, {title, size: TaskSize.SMALL}),
        await updateProjectStepAction(course.steps[0].id, {title}),
      ];
      for (const result of results) expect(result).toMatchObject(titleError);
    }
  });

  it('projects:R9 deleting a project: a step is all an action can delete', () => {
    expect(
      Object.keys(projectActions).filter(name => /delete|remove/i.test(name)),
    ).toEqual(['deleteProjectStepAction']);
  });
});
