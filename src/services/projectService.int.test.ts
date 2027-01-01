// Spec: design/specs/projects.md
import {beforeEach, describe, expect, it} from 'vitest';
import {prisma} from '@/lib/prisma';
import {TaskSize, TaskStatus, TaskType} from '@/utils/enums';
import {
  createProjectWithSteps,
  createWeek,
  finishStepsThisWeek,
  moveTasks,
  newHabit,
  newUserId,
} from '../../test/factories';
import {MOMENTS, freezeTime} from '../../test/time';
import {fetchBoard} from './boardService';
import {
  addProjectStep,
  archiveProject,
  deleteProjectStep,
  fetchProjectsPage,
  moveProjectStep,
  scheduleProjectStep,
  unarchiveProject,
  unscheduleProjectStep,
  updateProject,
  updateProjectStep,
} from './projectService';

let userId: string;

beforeEach(() => {
  userId = newUserId();
  freezeTime(MOMENTS.WEDNESDAY_NOON);
});

/** The project's path as `number title`, in step order. */
const readPath = async (projectId: string) =>
  (
    await prisma.task.findMany({
      where: {userId, projectId},
      orderBy: {instanceIndex: 'asc'},
      select: {instanceIndex: true, title: true},
    })
  ).map(({instanceIndex, title}) => `${instanceIndex} ${title}`);

const readSteps = (projectId: string) =>
  prisma.task.findMany({
    where: {userId, projectId},
    orderBy: {instanceIndex: 'asc'},
    select: {planId: true, status: true},
  });

const createCourse = () =>
  createProjectWithSteps(userId, 'Course', ['Unit 1', 'Unit 2', 'Unit 3']);

const createActiveWeek = (addProjectStepIds: string[] = []) =>
  createWeek(userId, {
    newTemplates: [newHabit('Run', TaskType.DAILY)],
    addProjectStepIds,
  });

/** The project's steps on this week's board, as `title status`. */
const readBoardSteps = async () =>
  ((await fetchBoard(userId))?.tasks ?? [])
    .filter(({type}) => type === TaskType.PROJECT)
    .map(({title, status}) => `${title} ${status}`)
    .sort();

describe('projects', () => {
  it('creates a project with its steps numbered from 1', async () => {
    const course = await createCourse();
    expect(
      course.steps.map(({type, status, planId}) => [type, status, planId]),
    ).toEqual(Array(3).fill([TaskType.PROJECT, TaskStatus.BACKLOG, null]));
    expect(await readPath(course.id)).toEqual([
      '1 Unit 1',
      '2 Unit 2',
      '3 Unit 3',
    ]);
  });

  it('projects:LIST-1 projects:ARC-3 lists every project newest first, archived ones included, with their steps flat', async () => {
    freezeTime(MOMENTS.MONDAY_NOON);
    const course = await createCourse();
    freezeTime(MOMENTS.WEDNESDAY_NOON);
    const book = await createProjectWithSteps(userId, 'Book', ['Part 1']);
    freezeTime(MOMENTS.THURSDAY_NOON);
    const desk = await createProjectWithSteps(userId, 'Desk', []);
    await archiveProject(userId, book.id);

    const page = await fetchProjectsPage(userId);
    expect(page.projects.map(({id, isArchived}) => [id, isArchived])).toEqual([
      [desk.id, false],
      [book.id, true],
      [course.id, false],
    ]);
    expect(page.steps.map(({title}) => title).sort()).toEqual([
      'Part 1',
      'Unit 1',
      'Unit 2',
      'Unit 3',
    ]);
  });

  it("projects:ST-4 sends this week's plan, and none once its week has ended", async () => {
    const {plan} = await createActiveWeek();
    expect((await fetchProjectsPage(userId)).activePlanId).toBe(plan.planId);
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);
    expect((await fetchProjectsPage(userId)).activePlanId).toBeNull();
  });

  it('projects:A6 renames a project; an empty goal clears it', async () => {
    const course = await createProjectWithSteps(
      userId,
      'Course',
      [],
      'Pass A2',
    );
    const result = await updateProject(userId, course.id, {
      title: 'Spanish',
      goal: '',
    });
    expect(result).toMatchObject({project: {title: 'Spanish', goal: null}});
  });

  it("projects:R12 never shows or changes another user's projects and steps", async () => {
    const course = await createCourse();
    const [unitOne, unitTwo] = course.steps;
    await createActiveWeek([unitOne.id]);
    const otherUserId = newUserId();
    await createWeek(otherUserId, {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
    });
    const noProject = {error: 'projectNotFound'};
    const noStep = {error: 'stepNotFound'};

    expect((await fetchProjectsPage(otherUserId)).projects).toEqual([]);
    expect(await updateProject(otherUserId, course.id, {title: 'x'})).toEqual(
      noProject,
    );
    expect(await archiveProject(otherUserId, course.id)).toEqual(noProject);
    expect(await unarchiveProject(otherUserId, course.id)).toEqual(noProject);
    expect(
      await addProjectStep(otherUserId, course.id, {
        title: 'x',
        size: TaskSize.SMALL,
      }),
    ).toEqual(noProject);
    expect(
      await moveProjectStep(otherUserId, course.id, {stepId: unitOne.id}),
    ).toEqual(noProject);
    expect(
      await updateProjectStep(otherUserId, unitOne.id, {title: 'x'}),
    ).toEqual(noStep);
    expect(await deleteProjectStep(otherUserId, unitOne.id)).toEqual(noStep);
    expect(await scheduleProjectStep(otherUserId, unitTwo.id)).toEqual(noStep);
    expect(await unscheduleProjectStep(otherUserId, unitOne.id)).toEqual(
      noStep,
    );
    expect(await readPath(course.id)).toEqual([
      '1 Unit 1',
      '2 Unit 2',
      '3 Unit 3',
    ]);
  });

  it('refuses invented ids', async () => {
    expect(await archiveProject(userId, 'course-1')).toEqual({
      error: 'projectNotFound',
    });
  });

  it('projects:R6 archiving takes unfinished steps off this week and the board; done steps stay on their plan', async () => {
    const course = await createCourse();
    const [unitOne, unitTwo, unitThree] = course.steps;
    const {plan} = await createActiveWeek([
      unitOne.id,
      unitTwo.id,
      unitThree.id,
    ]);
    await moveTasks(userId, [
      [unitOne.id, TaskStatus.DONE],
      [unitTwo.id, TaskStatus.TODO],
    ]);

    await archiveProject(userId, course.id);
    expect(await readSteps(course.id)).toEqual([
      {planId: plan.planId, status: TaskStatus.DONE},
      {planId: null, status: TaskStatus.BACKLOG},
      {planId: null, status: TaskStatus.BACKLOG},
    ]);
    expect(await readPath(course.id)).toEqual([
      '1 Unit 1',
      '2 Unit 2',
      '3 Unit 3',
    ]);
    expect(await readBoardSteps()).toEqual(['Unit 1 DONE']);
  });

  it("projects:R6 archiving takes unfinished steps off last week's plan", async () => {
    const course = await createCourse();
    const [unitOne] = course.steps;
    await createActiveWeek([unitOne.id]);
    await moveTasks(userId, [[unitOne.id, TaskStatus.TODO]]);
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);
    await fetchProjectsPage(userId);

    await archiveProject(userId, course.id);
    expect((await readSteps(course.id))[0]).toEqual({
      planId: null,
      status: TaskStatus.BACKLOG,
    });
  });

  it('projects:R7 finishing the last step leaves the project active', async () => {
    const course = await createCourse();
    await finishStepsThisWeek(
      userId,
      course.steps.map(({id}) => id),
    );
    const {projects} = await fetchProjectsPage(userId);
    expect(projects.map(({isArchived}) => isArchived)).toEqual([false]);
  });

  it('projects:R8 unarchiving brings the project back with its steps in the same order', async () => {
    const course = await createCourse();
    const [unitOne, , unitThree] = course.steps;
    await moveProjectStep(userId, course.id, {
      stepId: unitThree.id,
      beforeStepId: unitOne.id,
    });
    await archiveProject(userId, course.id);

    expect(await unarchiveProject(userId, course.id)).toMatchObject({
      project: {isArchived: false},
    });
    expect(await readPath(course.id)).toEqual([
      '1 Unit 3',
      '2 Unit 1',
      '3 Unit 2',
    ]);
  });
});

describe('steps', () => {
  it('projects:A12 projects:R4 adds a step at the end of the path, on no plan', async () => {
    const course = await createCourse();
    const result = await addProjectStep(userId, course.id, {
      title: 'Quiz',
      size: TaskSize.EXTRA_SMALL,
    });
    expect(result).toMatchObject({step: {points: 1, planId: null}});
    expect(await readPath(course.id)).toEqual([
      '1 Unit 1',
      '2 Unit 2',
      '3 Unit 3',
      '4 Quiz',
    ]);
  });

  it('projects:R2 a project takes its 50th step and refuses the next', async () => {
    const titles = Array.from({length: 49}, (_, index) => `Step ${index + 1}`);
    const course = await createProjectWithSteps(userId, 'Long course', titles);
    expect(
      await addProjectStep(userId, course.id, {
        title: 'The last one',
        size: TaskSize.SMALL,
      }),
    ).toMatchObject({step: {instanceIndex: 50}});
    expect(
      await addProjectStep(userId, course.id, {
        title: 'One too many',
        size: TaskSize.SMALL,
      }),
    ).toEqual({error: 'stepLimitReached'});
  });

  it('edits a step; a new size re-derives its points', async () => {
    const course = await createCourse();
    const result = await updateProjectStep(userId, course.steps[0].id, {
      size: TaskSize.LARGE,
      description: 'Chapters 1–3',
    });
    expect(result).toMatchObject({
      step: {size: TaskSize.LARGE, points: 5, description: 'Chapters 1–3'},
    });
  });

  it('projects:A14 an edited step changes on the board too', async () => {
    const course = await createCourse();
    const [unitOne] = course.steps;
    await createActiveWeek([unitOne.id]);
    await updateProjectStep(userId, unitOne.id, {title: 'Unit 1, again'});
    expect(await readBoardSteps()).toEqual(['Unit 1, again BACKLOG']);
  });

  it('projects:A15 projects:R4 a deleted step leaves the board too, and the ones after it move up', async () => {
    const course = await createCourse();
    const [unitOne, unitTwo] = course.steps;
    await createActiveWeek([unitOne.id, unitTwo.id]);
    await deleteProjectStep(userId, unitOne.id);
    expect(await readPath(course.id)).toEqual(['1 Unit 2', '2 Unit 3']);
    expect(await readBoardSteps()).toEqual(['Unit 2 BACKLOG']);
  });

  it("projects:R3 a done step can't be edited, deleted or moved, nor have a step placed before it", async () => {
    const course = await createCourse();
    const [unitOne, unitTwo] = course.steps;
    await finishStepsThisWeek(userId, [unitOne.id]);
    const refused = {error: 'stepNotFound'};

    expect(await updateProjectStep(userId, unitOne.id, {title: 'x'})).toEqual(
      refused,
    );
    expect(await deleteProjectStep(userId, unitOne.id)).toEqual(refused);
    expect(
      await moveProjectStep(userId, course.id, {stepId: unitOne.id}),
    ).toEqual(refused);
    expect(
      await moveProjectStep(userId, course.id, {
        stepId: unitTwo.id,
        beforeStepId: unitOne.id,
      }),
    ).toEqual(refused);
    expect(await readPath(course.id)).toEqual([
      '1 Unit 1',
      '2 Unit 2',
      '3 Unit 3',
    ]);
  });

  it('projects:A16 projects:R4 moves a step and renumbers the path', async () => {
    const course = await createCourse();
    const [unitOne, , unitThree] = course.steps;
    const result = await moveProjectStep(userId, course.id, {
      stepId: unitThree.id,
      beforeStepId: unitOne.id,
    });
    expect(
      'project' in result && result.project.steps.map(({title}) => title),
    ).toEqual(['Unit 3', 'Unit 1', 'Unit 2']);
    expect(await readPath(course.id)).toEqual([
      '1 Unit 3',
      '2 Unit 1',
      '3 Unit 2',
    ]);
  });

  it("projects:R4 a move changes a done step's number, never the done steps' order", async () => {
    const course = await createProjectWithSteps(userId, 'Course', [
      'Unit 1',
      'Unit 2',
      'Unit 3',
      'Unit 4',
    ]);
    const [unitOne, unitTwo, unitThree, unitFour] = course.steps;
    await finishStepsThisWeek(userId, [unitTwo.id, unitThree.id]);
    await moveProjectStep(userId, course.id, {
      stepId: unitFour.id,
      beforeStepId: unitOne.id,
    });
    expect(await readPath(course.id)).toEqual([
      '1 Unit 4',
      '2 Unit 1',
      '3 Unit 2',
      '4 Unit 3',
    ]);
  });

  it('refuses to move a step before itself', async () => {
    const course = await createCourse();
    const [unitOne] = course.steps;
    expect(
      await moveProjectStep(userId, course.id, {
        stepId: unitOne.id,
        beforeStepId: unitOne.id,
      }),
    ).toEqual({error: 'stepNotFound'});
  });
});

describe('an archived project', () => {
  it('projects:R5 refuses every change but unarchiving', async () => {
    const course = await createCourse();
    const [unitOne, unitTwo] = course.steps;
    await createActiveWeek();
    await archiveProject(userId, course.id);

    expect(await updateProject(userId, course.id, {title: 'Renamed'})).toEqual({
      error: 'projectNotFound',
    });
    expect(
      await addProjectStep(userId, course.id, {
        title: 'Unit 4',
        size: TaskSize.SMALL,
      }),
    ).toEqual({error: 'projectNotFound'});
    expect(
      await updateProjectStep(userId, unitOne.id, {title: 'Edited'}),
    ).toEqual({error: 'stepNotFound'});
    expect(await deleteProjectStep(userId, unitOne.id)).toEqual({
      error: 'stepNotFound',
    });
    expect(
      await moveProjectStep(userId, course.id, {stepId: unitTwo.id}),
    ).toEqual({error: 'projectNotFound'});
    expect(await scheduleProjectStep(userId, unitOne.id)).toEqual({
      error: 'stepNotFound',
    });
    expect(await readPath(course.id)).toEqual([
      '1 Unit 1',
      '2 Unit 2',
      '3 Unit 3',
    ]);

    expect(await unarchiveProject(userId, course.id)).toMatchObject({
      project: {title: 'Course', isArchived: false},
    });
  });
});

describe('scheduling', () => {
  it('projects:R10 refuses when this week has no plan', async () => {
    const course = await createCourse();
    expect(await scheduleProjectStep(userId, course.steps[0].id)).toEqual({
      error: 'noActivePlan',
    });
  });

  it("projects:A17 projects:A18 projects:R10 puts a later step in this week's backlog and takes it back to its place", async () => {
    const course = await createCourse();
    await createActiveWeek();
    const [, unitTwo] = course.steps;

    await scheduleProjectStep(userId, unitTwo.id);
    expect(await readBoardSteps()).toEqual(['Unit 2 BACKLOG']);

    await unscheduleProjectStep(userId, unitTwo.id);
    expect(await readBoardSteps()).toEqual([]);
    expect((await readSteps(course.id))[1]).toEqual({
      planId: null,
      status: TaskStatus.BACKLOG,
    });
    expect(await readPath(course.id)).toEqual([
      '1 Unit 1',
      '2 Unit 2',
      '3 Unit 3',
    ]);
  });

  it('projects:R10 refuses a step that is already on a plan', async () => {
    const course = await createCourse();
    const [unitOne] = course.steps;
    await createActiveWeek([unitOne.id]);
    expect(await scheduleProjectStep(userId, unitOne.id)).toEqual({
      error: 'stepNotFound',
    });
  });

  it("projects:R11 takes off only a step in this week's backlog, not one in Todo", async () => {
    const course = await createCourse();
    const [unitOne] = course.steps;
    const {plan} = await createActiveWeek([unitOne.id]);
    await moveTasks(userId, [[unitOne.id, TaskStatus.TODO]]);

    expect(await unscheduleProjectStep(userId, unitOne.id)).toEqual({
      error: 'stepNotFound',
    });
    expect((await readSteps(course.id))[0]).toEqual({
      planId: plan.planId,
      status: TaskStatus.TODO,
    });
  });

  it("projects:R11 takes off only this week's steps, not last week's", async () => {
    const course = await createCourse();
    const [unitOne] = course.steps;
    const {plan} = await createActiveWeek([unitOne.id]);
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);

    expect(await unscheduleProjectStep(userId, unitOne.id)).toEqual({
      error: 'stepNotFound',
    });
    const [stored] = await readSteps(course.id);
    expect(stored.planId).toBe(plan.planId);
  });
});
