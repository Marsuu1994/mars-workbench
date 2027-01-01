// Spec: design/specs/mcp.md
import {beforeEach, describe, expect, it} from 'vitest';
import {getBoardTasksByPlanId} from '@/lib/db/tasks';
import {prisma} from '@/lib/prisma';
import {projectPatchSchema, projectSpecSchema} from '@/schemas';
import {TaskSize, TaskStatus, TaskType} from '@/utils/enums';
import {PLANNING_ERROR} from '@/utils/errorMessages';
import {
  createWeek,
  finishStepsThisWeek,
  newHabit,
  newUserId,
} from '../../test/factories';
import {MOMENTS, freezeTime} from '../../test/time';
import {createProjectFromSpec, patchProject} from './projectPlanningService';

let userId: string;

beforeEach(() => {
  userId = newUserId();
  freezeTime(MOMENTS.WEDNESDAY_NOON);
});

const createCourse = async (stepCount = 3) => {
  const {project} = await createProjectFromSpec(
    userId,
    projectSpecSchema.parse({
      title: 'Course',
      steps: Array.from({length: stepCount}, (_, index) => ({
        title: `Unit ${index + 1}`,
        size: TaskSize.SMALL,
      })),
    }),
  );
  return project;
};

const patch = (input: Parameters<typeof projectPatchSchema.parse>[0]) =>
  patchProject(userId, projectPatchSchema.parse(input));

const createActiveWeek = (addProjectStepIds: string[] = []) =>
  createWeek(userId, {
    newTemplates: [newHabit('Run', TaskType.DAILY)],
    addProjectStepIds,
  });

const readTitles = async (projectId: string) =>
  (
    await prisma.task.findMany({
      where: {userId, projectId},
      orderBy: {instanceIndex: 'asc'},
      select: {title: true},
    })
  ).map(({title}) => title);

const readStep = (stepId: string) =>
  prisma.task.findUniqueOrThrow({
    where: {id: stepId},
    select: {planId: true, status: true, doneAt: true},
  });

describe('createProjectFromSpec', () => {
  it('mcp:PROJ-1 mcp:R6 mcp:R6-1 creates a project whose steps are all upcoming', async () => {
    await createActiveWeek();
    const project = await createCourse();
    expect(project).toMatchObject({
      title: 'Course',
      doneCount: 0,
      stepCount: 3,
      allStepsDone: false,
    });
    expect(
      project.steps.map(({title, stepNumber, state}) => [
        title,
        stepNumber,
        state,
      ]),
    ).toEqual([
      ['Unit 1', 1, 'UPCOMING'],
      ['Unit 2', 2, 'UPCOMING'],
      ['Unit 3', 3, 'UPCOMING'],
    ]);
    expect(await readStep(project.steps[0].stepId)).toMatchObject({
      planId: null,
    });
  });

  it('mcp:PROJ-1 creates a project with no steps yet', async () => {
    expect(await createCourse(0)).toMatchObject({stepCount: 0, steps: []});
  });
});

describe('patchProject', () => {
  it('mcp:PROJ-2 mcp:PROJ-2-1 mcp:PROJ-2-3 mcp:RES-1 mcp:RES-1-3 mcp:RES-2 mcp:RES-2-2 removes, edits, moves, adds and completes steps in one go, then renumbers', async () => {
    const project = await createCourse();
    const [unitOne, unitTwo, unitThree] = project.steps;

    const {changes, project: patched} = await patch({
      projectId: project.projectId,
      title: 'Spanish',
      goal: 'Hold a chat',
      removeStepIds: [unitOne.stepId],
      updateSteps: [{stepId: unitTwo.stepId, title: 'Unit 2 — Past tense'}],
      moveSteps: [{stepId: unitThree.stepId, beforeStepId: unitTwo.stepId}],
      addSteps: [{title: 'Quiz', size: TaskSize.EXTRA_SMALL}],
      completeStepIds: [unitThree.stepId],
    });

    expect(patched.title).toBe('Spanish');
    expect(await readTitles(project.projectId)).toEqual([
      'Unit 3',
      'Unit 2 — Past tense',
      'Quiz',
    ]);
    expect(
      patched.steps.map(({title, stepNumber, state}) => [
        title,
        stepNumber,
        state,
      ]),
    ).toEqual([
      ['Unit 3', 1, 'DONE'],
      ['Unit 2 — Past tense', 2, 'UPCOMING'],
      ['Quiz', 3, 'UPCOMING'],
    ]);
    // No title or goal among them: only the project shows those
    expect(changes).toEqual({
      removedSteps: [{id: unitOne.stepId, title: 'Unit 1'}],
      updatedSteps: [{id: unitTwo.stepId, title: 'Unit 2 — Past tense'}],
      movedSteps: [{id: unitThree.stepId, title: 'Unit 3'}],
      addedSteps: [{id: expect.any(String), title: 'Quiz'}],
      completedSteps: [{id: unitThree.stepId, title: 'Unit 3'}],
    });
  });

  it('mcp:PROJ-2 mcp:PROJ-2-2 sets the goal, and an empty one clears it', async () => {
    const {projectId} = await createCourse();
    const {project: withGoal} = await patch({projectId, goal: 'Hold a chat'});
    expect(withGoal.goal).toBe('Hold a chat');
    const {project: cleared} = await patch({projectId, goal: ''});
    expect(cleared.goal).toBeNull();
  });

  it('mcp:PROJ-3 mcp:R6 mcp:R6-1 places new and moved steps before the step named, or at the end', async () => {
    await createActiveWeek();
    const {projectId, steps} = await createCourse();
    const [unitOne, unitTwo, unitThree] = steps;
    const {project: patched} = await patch({
      projectId,
      moveSteps: [
        {stepId: unitThree.stepId, beforeStepId: unitOne.stepId},
        {stepId: unitOne.stepId},
      ],
      addSteps: [
        {
          title: 'Warm-up',
          size: TaskSize.SMALL,
          beforeStepId: unitTwo.stepId,
        },
        {title: 'Quiz', size: TaskSize.SMALL},
      ],
    });
    expect(patched.steps.map(({title}) => title)).toEqual([
      'Unit 3',
      'Warm-up',
      'Unit 2',
      'Unit 1',
      'Quiz',
    ]);
    expect(patched.steps.map(({state}) => state)).toEqual(
      patched.steps.map(() => 'UPCOMING'),
    );
  });

  it('mcp:PROJ-4 removing a step moves the later ones up and takes it off the board', async () => {
    const {projectId, steps} = await createCourse();
    const [unitOne] = steps;
    const {plan} = await createActiveWeek([unitOne.stepId]);

    const {project: patched} = await patch({
      projectId,
      removeStepIds: [unitOne.stepId],
    });
    expect(
      patched.steps.map(({title, stepNumber}) => [title, stepNumber]),
    ).toEqual([
      ['Unit 2', 1],
      ['Unit 3', 2],
    ]);
    const board = await getBoardTasksByPlanId(userId, plan.planId);
    expect(board.map(({title}) => title)).toEqual(['Run']);
  });

  it('mcp:R2 rejects the whole patch when a step is done, and writes nothing', async () => {
    const project = await createCourse();
    const [unitOne, unitTwo] = project.steps;
    await finishStepsThisWeek(userId, [unitOne.stepId]);

    await expect(
      patch({
        projectId: project.projectId,
        title: 'Never written',
        removeStepIds: [unitOne.stepId, unitTwo.stepId],
      }),
    ).rejects.toThrow(PLANNING_ERROR.STEPS_DONE([unitOne.stepId]));
    expect(await readTitles(project.projectId)).toEqual([
      'Unit 1',
      'Unit 2',
      'Unit 3',
    ]);
    const {title} = await prisma.project.findUniqueOrThrow({
      where: {id: project.projectId},
      select: {title: true},
    });
    expect(title).toBe('Course');
  });

  it('mcp:R15 locks a done step: no edit, move, removal, second completion or step before it', async () => {
    const {projectId, steps} = await createCourse();
    const [{stepId: doneId}, {stepId}] = steps;
    await patch({projectId, completeStepIds: [doneId]});

    for (const change of [
      {updateSteps: [{stepId: doneId, title: 'Renamed'}]},
      {moveSteps: [{stepId: doneId}]},
      {removeStepIds: [doneId]},
      {completeStepIds: [doneId]},
      {moveSteps: [{stepId, beforeStepId: doneId}]},
      {addSteps: [{title: 'Quiz', size: TaskSize.SMALL, beforeStepId: doneId}]},
    ]) {
      await expect(patch({projectId, ...change})).rejects.toThrow(
        PLANNING_ERROR.STEPS_DONE([doneId]),
      );
    }
  });

  it('mcp:R16 places a step only before another one that stays on the path', async () => {
    const {projectId, steps} = await createCourse();
    const [{stepId: unitOneId}, {stepId: unitTwoId}] = steps;
    const [{stepId: foreignId}] = (await createCourse(1)).steps;

    await expect(
      patch({
        projectId,
        moveSteps: [{stepId: unitOneId, beforeStepId: unitOneId}],
      }),
    ).rejects.toThrow(PLANNING_ERROR.STEP_POSITION_INVALID([unitOneId]));
    await expect(
      patch({
        projectId,
        removeStepIds: [unitTwoId],
        moveSteps: [{stepId: unitOneId, beforeStepId: unitTwoId}],
      }),
    ).rejects.toThrow(PLANNING_ERROR.STEP_POSITION_INVALID([unitTwoId]));
    await expect(
      patch({
        projectId,
        moveSteps: [{stepId: unitOneId, beforeStepId: foreignId}],
      }),
    ).rejects.toThrow(PLANNING_ERROR.STEPS_NOT_IN_PROJECT([foreignId]));
  });

  it("mcp:PROJ-5 mcp:PROJ-5-1 completes a step on no week, crediting this week's plan", async () => {
    const project = await createCourse();
    const [unitOne, unitTwo] = project.steps;
    const {plan} = await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
    });

    const {changes, project: patched} = await patch({
      projectId: project.projectId,
      updateSteps: [{stepId: unitTwo.stepId, title: 'Unit 2 — Past tense'}],
      completeStepIds: [unitTwo.stepId],
    });

    expect(changes.completedSteps).toEqual([
      {id: unitTwo.stepId, title: 'Unit 2 — Past tense'},
    ]);
    expect(patched.doneCount).toBe(1);
    expect(patched.steps.map(({state}) => state)).toEqual([
      'UPCOMING',
      'DONE',
      'UPCOMING',
    ]);
    expect(await readStep(unitTwo.stepId)).toEqual({
      planId: plan.planId,
      status: TaskStatus.DONE,
      doneAt: new Date(MOMENTS.WEDNESDAY_NOON),
    });
    expect(await readStep(unitOne.stepId)).toMatchObject({
      planId: null,
      status: TaskStatus.BACKLOG,
    });
  });

  it('mcp:PROJ-5 mcp:PROJ-5-2 completes a step on no plan when the week has none', async () => {
    const project = await createCourse();
    const [unitOne] = project.steps;
    await patch({
      projectId: project.projectId,
      completeStepIds: [unitOne.stepId],
    });
    expect(await readStep(unitOne.stepId)).toMatchObject({
      planId: null,
      status: TaskStatus.DONE,
    });
  });

  it("mcp:PROJ-5 mcp:PROJ-5-4 keeps a step left on last week's plan there when it is completed", async () => {
    freezeTime(MOMENTS.MONDAY_NOON);
    const project = await createCourse();
    const [unitOne] = project.steps;
    const {plan: lastPlan} = await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
      addProjectStepIds: [unitOne.stepId],
    });
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);

    await patch({
      projectId: project.projectId,
      completeStepIds: [unitOne.stepId],
    });
    expect(await readStep(unitOne.stepId)).toMatchObject({
      planId: lastPlan.planId,
      status: TaskStatus.DONE,
    });
  });

  it('mcp:PROJ-5 mcp:PROJ-5-3 mcp:PROJ-6 completes before it archives, so the finished step keeps its week', async () => {
    const project = await createCourse();
    const [unitOne, unitTwo] = project.steps;
    const {plan} = await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
      addProjectStepIds: [unitOne.stepId, unitTwo.stepId],
    });

    await patch({
      projectId: project.projectId,
      completeStepIds: [unitOne.stepId],
      archived: true,
    });
    expect(await readStep(unitOne.stepId)).toMatchObject({
      planId: plan.planId,
      status: TaskStatus.DONE,
    });
    expect(await readStep(unitTwo.stepId)).toMatchObject({planId: null});
  });

  it('mcp:R2 refuses to complete a done step or one of another project, and writes nothing', async () => {
    const project = await createCourse();
    const otherProject = await createCourse(1);
    const [unitOne, unitTwo] = project.steps;
    const [otherStep] = otherProject.steps;
    await finishStepsThisWeek(userId, [unitOne.stepId]);

    await expect(
      patch({
        projectId: project.projectId,
        completeStepIds: [unitOne.stepId, unitTwo.stepId, otherStep.stepId],
      }),
    ).rejects.toThrow(
      PLANNING_ERROR.PATCH_REJECTED([
        PLANNING_ERROR.STEPS_NOT_IN_PROJECT([otherStep.stepId]),
        PLANNING_ERROR.STEPS_DONE([unitOne.stepId]),
      ]),
    );
    for (const {stepId} of [unitTwo, otherStep]) {
      expect(await readStep(stepId)).toMatchObject({
        status: TaskStatus.BACKLOG,
      });
    }
  });

  it('mcp:R14 refuses a path longer than 50 steps', async () => {
    const project = await createCourse(50);
    await expect(
      patch({
        projectId: project.projectId,
        addSteps: [{title: 'One too many', size: TaskSize.SMALL}],
      }),
    ).rejects.toThrow(PLANNING_ERROR.PROJECT_STEP_LIMIT(51));
  });

  it('mcp:PROJ-2 mcp:PROJ-2-4 mcp:PROJ-6 mcp:PROJ-7 mcp:R17 mcp:RES-2 mcp:RES-2-2 archives, refuses changes while archived, and unarchives', async () => {
    const project = await createCourse();
    const [unitOne] = project.steps;
    await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
      addProjectStepIds: [unitOne.stepId],
    });

    const {changes, project: archived} = await patch({
      projectId: project.projectId,
      archived: true,
    });
    expect(changes.archived).toBe(true);
    // Archiving took the step off the week
    expect(archived.steps[0].state).toBe('UPCOMING');
    expect(await readStep(unitOne.stepId)).toMatchObject({planId: null});

    await expect(
      patch({projectId: project.projectId, title: 'Renamed'}),
    ).rejects.toThrow(PLANNING_ERROR.PROJECT_ARCHIVED(project.projectId));

    const {changes: unarchiving, project: unarchived} = await patch({
      projectId: project.projectId,
      archived: false,
      title: 'Back on',
    });
    expect(unarchiving.archived).toBe(false);
    expect(unarchived.title).toBe('Back on');
    expect(unarchived.steps.map(({title, state}) => [title, state])).toEqual([
      ['Unit 1', 'UPCOMING'],
      ['Unit 2', 'UPCOMING'],
      ['Unit 3', 'UPCOMING'],
    ]);
    const {isArchived} = await prisma.project.findUniqueOrThrow({
      where: {id: project.projectId},
      select: {isArchived: true},
    });
    expect(isArchived).toBe(false);
  });

  it("mcp:R5 refuses another user's project", async () => {
    const project = await createCourse();
    await expect(
      patchProject(
        newUserId(),
        projectPatchSchema.parse({projectId: project.projectId, title: 'x'}),
      ),
    ).rejects.toThrow(PLANNING_ERROR.PROJECT_NOT_FOUND(project.projectId));
  });
});
