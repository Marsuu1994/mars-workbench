// Spec: design/specs/mcp.md
import {beforeEach, describe, expect, it} from 'vitest';
import {PlanStatus} from '@/generated/prisma/client';
import type {TaskItem} from '@/lib/db/tasks';
import {prisma} from '@/lib/prisma';
import {planPatchSchema, planSpecSchema, projectPatchSchema} from '@/schemas';
import {
  PlanMode,
  PriorityQuadrant,
  TaskSize,
  TaskStatus,
  TaskType,
} from '@/utils/enums';
import {PLANNING_ERROR} from '@/utils/errorMessages';
import {
  createOneOff,
  createProjectWithSteps,
  createWeek,
  moveTasks,
  newHabit,
  newUserId,
} from '../../test/factories';
import {MOMENTS, NEXT_WEEK_KEY, WEEK_KEY, freezeTime} from '../../test/time';
import {completeMatrixTask, trackTaskThisWeek} from './matrixService';
import {TemplateNotFoundError} from './planService';
import {patchProject} from './projectPlanningService';
import {archiveProject} from './projectService';
import {
  createPlanFromSpec,
  getPlanningContext,
  patchActivePlan,
  updateHabit,
} from './planningService';

let userId: string;

beforeEach(() => {
  userId = newUserId();
  freezeTime(MOMENTS.WEDNESDAY_NOON);
});

const RUN = newHabit('Run', TaskType.DAILY, 2);
const REVIEW = newHabit('Review', TaskType.WEEKLY, 2);

/**
 * Freezes the clock this many minutes past noon on Wednesday, for rows whose
 * order is the order they were created in.
 */
const freezeMinute = (minute: number) =>
  freezeTime(`2026-10-14T19:${String(minute).padStart(2, '0')}:00Z`);

const readTask = (taskId: string) =>
  prisma.task.findUniqueOrThrow({
    where: {id: taskId},
    select: {planId: true, status: true, instanceIndex: true},
  });

const countTasks = (where: {templateId?: string; status?: TaskStatus}) =>
  prisma.task.count({where: {userId, ...where}});

const patch = (input: Parameters<typeof planPatchSchema.parse>[0]) =>
  patchActivePlan(userId, planPatchSchema.parse(input));

/**
 * Last week (W42): two habits, a one-off and a step on it, both unfinished,
 * then the clock moves to next Monday so W42 waits as lastPlan.
 */
const createLastWeek = async () => {
  freezeTime(MOMENTS.MONDAY_NOON);
  const {steps} = await createProjectWithSteps(userId, 'Course', [
    'Unit 1',
    'Unit 2',
  ]);
  const passport = await createOneOff(userId, {title: 'Renew passport'});
  const {plan} = await createWeek(userId, {
    newTemplates: [RUN, REVIEW],
    addProjectStepIds: [steps[0].id],
  });
  await trackTaskThisWeek(userId, passport.id, TaskStatus.TODO);
  freezeTime(MOMENTS.NEXT_MONDAY_NOON);
  return {lastPlan: plan, passport, steps};
};

describe('getPlanningContext', () => {
  it("mcp:ST-1 mcp:CTX-1 mcp:CTX-1-1 describes a new user's week", async () => {
    expect(await getPlanningContext(userId)).toEqual({
      today: '2026-10-14',
      weekday: 'Wednesday',
      timeZone: 'America/Los_Angeles',
      week: {periodKey: WEEK_KEY, start: '2026-10-12', end: '2026-10-18'},
      activePlan: null,
      lastPlan: null,
      templates: [],
      projects: [],
      archivedProjects: [],
      oneOffTasks: [],
    });
  });

  it("mcp:ST-2 mcp:CTX-3 mcp:CTX-3-3 mcp:CTX-4 mcp:CTX-4-3 reports last week's progress and what waits to carry over", async () => {
    const {lastPlan, passport, steps} = await createLastWeek();
    const context = await getPlanningContext(userId);

    expect(context.activePlan).toBeNull();
    expect(context.lastPlan).toMatchObject({
      planId: lastPlan.planId,
      periodKey: WEEK_KEY,
      oneOffTasks: [{taskId: passport.id, status: TaskStatus.TODO}],
      projectSteps: [{stepId: steps[0].id, stepNumber: 1}],
      // Monday's two runs and the two reviews all expired
      overall: {completed: 0, expired: 4, total: 4, completionRate: 0},
    });
    expect(context.templates.map(({title}) => title).sort()).toEqual([
      'Review',
      'Run',
    ]);
    expect(context.projects[0].steps.map(({state}) => state)).toEqual([
      'LAST_WEEK',
      'UPCOMING',
    ]);
    expect(context.oneOffTasks).toEqual([
      expect.objectContaining({taskId: passport.id, state: 'LAST_WEEK'}),
    ]);
  });

  it('mcp:CTX-1 mcp:CTX-1-5 mcp:CTX-4 mcp:CTX-4-1 mcp:CTX-4-2 lists the unfinished one-offs in matrix order, each with its week', async () => {
    const garage = await createOneOff(userId, {
      title: 'Clean the garage',
      quadrant: PriorityQuadrant.MAYBE_LATER,
      size: TaskSize.MEDIUM,
    });
    freezeMinute(1);
    const dentist = await createOneOff(userId, {title: 'Book dentist'});
    freezeMinute(2);
    const taxes = await createOneOff(userId, {title: 'File tax extension'});
    const rent = await createOneOff(userId, {title: 'Pay rent'});
    const passport = await createOneOff(userId, {
      title: 'Renew passport',
      quadrant: PriorityQuadrant.SCHEDULE,
    });
    await createWeek(userId, {newTemplates: [RUN]});
    await trackTaskThisWeek(userId, dentist.id, TaskStatus.TODO);
    await completeMatrixTask(userId, taxes.id);

    const context = await getPlanningContext(userId);

    expect(context.oneOffTasks).toEqual([
      {
        taskId: dentist.id,
        title: 'Book dentist',
        description: null,
        size: TaskSize.SMALL,
        points: 2,
        quadrant: PriorityQuadrant.DO_FIRST,
        state: 'THIS_WEEK',
        createdOn: '2026-10-14',
      },
      expect.objectContaining({taskId: rent.id, state: 'UNTRACKED'}),
      expect.objectContaining({taskId: passport.id, state: 'UNTRACKED'}),
      expect.objectContaining({taskId: garage.id, state: 'UNTRACKED'}),
    ]);
  });

  it('mcp:CTX-1 mcp:CTX-1-2 mcp:CTX-1-3 mcp:CTX-1-4 lists the habits and the projects, newest first', async () => {
    const {plan} = await createWeek(userId, {newTemplates: [RUN]});
    freezeMinute(1);
    await patch({planId: plan.planId, newTemplates: [REVIEW]});
    await patch({
      planId: plan.planId,
      removeTemplateIds: [await getTemplateId('Run')],
    });
    for (const [index, title] of ['Course', 'Book', 'Old', 'Older'].entries()) {
      freezeMinute(index + 2);
      const {id, steps} = await createProjectWithSteps(
        userId,
        title,
        ['Part 1', 'Part 2'],
        `Finish ${title}`,
      );
      await completeStep(steps[0]);
      if (title.startsWith('Old')) await archiveProject(userId, id);
    }

    const {templates, projects, archivedProjects} =
      await getPlanningContext(userId);
    // Run is on no plan any more, and is still the user's habit
    expect(templates).toEqual([
      {
        templateId: await getTemplateId('Review'),
        title: 'Review',
        description: REVIEW.description,
        size: TaskSize.SMALL,
        points: 2,
      },
      expect.objectContaining({title: 'Run'}),
    ]);
    expect(projects).toMatchObject(
      ['Book', 'Course'].map(title => ({
        title,
        goal: `Finish ${title}`,
        doneCount: 1,
        stepCount: 2,
        steps: [
          {title: 'Part 1', stepNumber: 1},
          {title: 'Part 2', stepNumber: 2},
        ],
      })),
    );
    expect(archivedProjects).toEqual(
      ['Older', 'Old'].map(title => ({
        projectId: expect.any(String),
        title,
        goal: `Finish ${title}`,
        doneCount: 1,
        stepCount: 2,
      })),
    );
  });

  it("mcp:ST-3 mcp:CTX-2 mcp:CTX-2-1 mcp:CTX-2-2 mcp:CTX-2-3 mcp:CTX-2-4 mcp:CTX-2-5 describes this week's plan and its progress", async () => {
    const book = await createProjectWithSteps(userId, 'Book', ['Ch 1', 'Ch 2']);
    freezeMinute(1);
    const course = await createProjectWithSteps(userId, 'Course', [
      'Unit 1',
      'Unit 2',
    ]);
    const passport = await createOneOff(userId, {title: 'Renew passport'});
    freezeMinute(2);
    const taxes = await createOneOff(userId, {title: 'File tax extension'});
    const {plan} = await createWeek(userId, {
      description: 'Deep work week',
      mode: PlanMode.EXTREME,
      newTemplates: [RUN, REVIEW],
      addOneOffTaskIds: [taxes.id, passport.id],
      addProjectStepIds: [...course.steps, ...book.steps].map(({id}) => id),
    });
    const [firstRun] = await prisma.task.findMany({
      where: {userId, templateId: await getTemplateId('Run')},
    });
    await moveTasks(userId, [
      [firstRun.id, TaskStatus.DONE],
      [taxes.id, TaskStatus.DONE],
      [course.steps[0].id, TaskStatus.DONE],
      [book.steps[1].id, TaskStatus.TODO],
    ]);
    // Wednesday's second run expires, and Thursday gets two more
    freezeTime(MOMENTS.THURSDAY_NOON);

    const {activePlan, lastPlan} = await getPlanningContext(userId);
    expect(lastPlan).toBeNull();
    expect(activePlan).toMatchObject({
      planId: plan.planId,
      description: 'Deep work week',
      mode: PlanMode.EXTREME,
      oneOffTasks: [
        {title: 'Renew passport', status: TaskStatus.TODO},
        {title: 'File tax extension', status: TaskStatus.DONE},
      ],
      projectSteps: [
        {title: 'Unit 1', status: TaskStatus.DONE},
        {title: 'Unit 2', status: TaskStatus.BACKLOG},
        {title: 'Ch 1', status: TaskStatus.BACKLOG},
        {title: 'Ch 2', status: TaskStatus.TODO},
      ],
      overall: {completed: 1, expired: 1, total: 6},
    });
    expect(activePlan?.templates).toHaveLength(2);
    expect(activePlan?.templates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: 'Run',
          type: TaskType.DAILY,
          frequency: 2,
          completed: 1,
          expired: 1,
          total: 4,
        }),
        expect.objectContaining({
          title: 'Review',
          type: TaskType.WEEKLY,
          frequency: 2,
          completed: 0,
          expired: 0,
          total: 2,
        }),
      ]),
    );
  });

  it('mcp:CTX-3 mcp:CTX-3-1 mcp:CTX-3-2 mcp:CTX-3-4 says where each step sits on the weeks', async () => {
    const {steps} = await createProjectWithSteps(userId, 'Course', [
      'Unit 1',
      'Unit 2',
      'Unit 3',
    ]);
    await createWeek(userId, {
      addProjectStepIds: [steps[0].id, steps[1].id],
    });
    await moveTasks(userId, [[steps[0].id, TaskStatus.DONE]]);
    freezeTime(MOMENTS.THURSDAY_NOON);

    const {projects} = await getPlanningContext(userId);
    expect(projects[0].steps).toMatchObject([
      {state: 'DONE', doneOn: '2026-10-14'},
      {state: 'THIS_WEEK', doneOn: null},
      {state: 'UPCOMING', doneOn: null},
    ]);
  });
});

describe('createPlanFromSpec', () => {
  it("creates this week's plan and generates its habit instances", async () => {
    const {plan} = await createWeek(userId, {newTemplates: [RUN, REVIEW]});

    expect(plan).toMatchObject({periodKey: WEEK_KEY, mode: PlanMode.NORMAL});
    // Lines created together share a createdAt, so their order is the DB's
    expect(
      plan.templates
        .map(({title, type, frequency, total}) => [
          title,
          type,
          frequency,
          total,
        ])
        .sort(),
    ).toEqual([
      ['Review', TaskType.WEEKLY, 2, 2],
      ['Run', TaskType.DAILY, 2, 2],
    ]);
  });

  it('mcp:NEW-1 mcp:NEW-2 runs the habits the call names, in Normal mode unless told', async () => {
    const {lastPlan} = await createLastWeek();
    expect(lastPlan).toMatchObject({mode: PlanMode.NORMAL, description: null});

    const {plan} = await createWeek(userId, {
      description: 'Deep work week',
      mode: PlanMode.EXTREME,
      templates: [
        {
          templateId: await getTemplateId('Run'),
          type: TaskType.WEEKLY,
          frequency: 3,
        },
      ],
      newTemplates: [newHabit('Stretch', TaskType.DAILY, 2)],
    });
    expect(plan).toMatchObject({
      description: 'Deep work week',
      mode: PlanMode.EXTREME,
    });
    expect(
      plan.templates
        .map(({title, type, frequency}) => [title, type, frequency])
        .sort(),
    ).toEqual([
      ['Run', TaskType.WEEKLY, 3],
      ['Stretch', TaskType.DAILY, 2],
    ]);
    const {templates} = await getPlanningContext(userId);
    expect(templates.map(({title}) => title).sort()).toEqual([
      'Review',
      'Run',
      'Stretch',
    ]);
  });

  it('mcp:R7 refuses a second plan for the same week', async () => {
    const {plan} = await createWeek(userId, {newTemplates: [RUN]});
    await expect(createWeek(userId, {newTemplates: [REVIEW]})).rejects.toThrow(
      PLANNING_ERROR.ACTIVE_PLAN_EXISTS(plan.planId),
    );
  });

  it('mcp:R8 refuses an empty plan', async () => {
    await expect(createWeek(userId, {})).rejects.toThrow(
      PLANNING_ERROR.EMPTY_PLAN,
    );
  });

  it("mcp:R2 refuses another user's template and writes nothing", async () => {
    const otherUserId = newUserId();
    const {plan: otherPlan} = await createWeek(otherUserId, {
      newTemplates: [RUN],
    });
    const {templateId} = otherPlan.templates[0];

    await expect(
      createWeek(userId, {
        templates: [{templateId, type: TaskType.DAILY, frequency: 1}],
        newTemplates: [REVIEW],
      }),
    ).rejects.toBeInstanceOf(TemplateNotFoundError);
    expect(await prisma.plan.count({where: {userId}})).toBe(0);
    expect(await prisma.taskTemplate.count({where: {userId}})).toBe(0);
  });

  it('mcp:R12 mcp:R12-1 adds only upcoming steps: none done, left on last week, or in an archived project', async () => {
    const {steps} = await createLastWeek();
    const course = await createProjectWithSteps(userId, 'Spanish', ['Unit 1']);
    await completeStep(course.steps[0]);
    const archived = await createProjectWithSteps(userId, 'Old', ['Part 1']);
    await archiveProject(userId, archived.id);
    const notUpcomingIds = [
      steps[0].id,
      course.steps[0].id,
      archived.steps[0].id,
    ];

    await expect(
      createWeek(userId, {
        newTemplates: [RUN],
        addProjectStepIds: [...notUpcomingIds, steps[1].id],
      }),
    ).rejects.toThrow(
      PLANNING_ERROR.PROJECT_STEPS_NOT_UPCOMING(notUpcomingIds),
    );
  });

  it('mcp:NEW-5 mcp:R6 mcp:R6-2 puts an upcoming step in the backlog, and creates no project', async () => {
    const {steps} = await createProjectWithSteps(userId, 'Course', ['Unit 1']);
    const {plan} = await createWeek(userId, {addProjectStepIds: [steps[0].id]});
    expect(await readTask(steps[0].id)).toMatchObject({
      planId: plan.planId,
      status: TaskStatus.BACKLOG,
    });

    await patch({planId: plan.planId, newTemplates: [RUN]});
    expect(await prisma.project.count({where: {userId}})).toBe(1);
  });

  it("mcp:ST-3 mcp:NEW-3 mcp:NEW-3-1 mcp:NEW-6 carries over last week's unfinished one-offs and steps by default", async () => {
    const {lastPlan, passport, steps} = await createLastWeek();
    const {plan} = await createWeek(userId, {
      templates: [{...RUN, templateId: await getTemplateId('Run')}],
    });

    expect(plan.periodKey).toBe(NEXT_WEEK_KEY);
    expect(plan.oneOffTasks.map(({taskId}) => taskId)).toEqual([passport.id]);
    expect(plan.projectSteps.map(({stepId}) => stepId)).toEqual([steps[0].id]);
    const closedPlan = await prisma.plan.findUniqueOrThrow({
      where: {id: lastPlan.planId},
    });
    expect(closedPlan.status).toBe(PlanStatus.COMPLETED);
    expect(await getPlanningContext(userId)).toMatchObject({
      activePlan: {planId: plan.planId},
      lastPlan: null,
    });
  });

  it('mcp:NEW-3 mcp:NEW-3-2 returns what it does not carry: one-offs to the matrix, steps to their project', async () => {
    const {passport, steps} = await createLastWeek();
    await createWeek(userId, {
      newTemplates: [newHabit('Stretch', TaskType.DAILY)],
      carryOverOneOffTaskIds: [],
      carryOverProjectStepIds: [],
    });

    // Off any week, back in the backlog of the matrix and the project
    for (const taskId of [passport.id, steps[0].id]) {
      expect(await readTask(taskId)).toMatchObject({
        planId: null,
        status: TaskStatus.BACKLOG,
      });
    }
  });

  it('mcp:NEW-3 mcp:NEW-3-1 mcp:NEW-3-2 carries the one-offs it is told to, and every step when told nothing of them', async () => {
    freezeTime(MOMENTS.MONDAY_NOON);
    const passport = await createOneOff(userId, {title: 'Renew passport'});
    const dentist = await createOneOff(userId, {title: 'Book dentist'});
    const {steps} = await createProjectWithSteps(userId, 'Course', [
      'Unit 1',
      'Unit 2',
    ]);
    await createWeek(userId, {
      addOneOffTaskIds: [passport.id, dentist.id],
      addProjectStepIds: steps.map(({id}) => id),
    });
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);

    const {plan} = await createWeek(userId, {
      carryOverOneOffTaskIds: [dentist.id],
    });
    expect(plan.oneOffTasks.map(({title}) => title)).toEqual(['Book dentist']);
    expect(plan.projectSteps.map(({title}) => title)).toEqual([
      'Unit 1',
      'Unit 2',
    ]);
    expect(await readTask(passport.id)).toMatchObject({planId: null});
  });

  it("mcp:NEW-4 puts untracked one-offs on the new week, in the user's to-do", async () => {
    const {passport} = await createLastWeek();
    const dentist = await createOneOff(userId, {title: 'Book dentist'});
    const {plan} = await createWeek(userId, {addOneOffTaskIds: [dentist.id]});

    expect(
      plan.oneOffTasks.map(({taskId, status}) => [taskId, status]).sort(),
    ).toEqual(
      [
        [passport.id, TaskStatus.TODO],
        [dentist.id, TaskStatus.TODO],
      ].sort(),
    );
  });

  it("mcp:R2 mcp:R11 mcp:R11-1 mcp:R13 refuses to add a one-off that isn't untracked, or one listed twice", async () => {
    const {passport} = await createLastWeek();
    const dentist = await createOneOff(userId, {title: 'Book dentist'});
    await expect(
      createWeek(userId, {
        newTemplates: [RUN],
        addOneOffTaskIds: [passport.id, dentist.id, dentist.id],
      }),
    ).rejects.toThrow(
      PLANNING_ERROR.PATCH_REJECTED([
        PLANNING_ERROR.ONE_OFF_TASKS_NOT_UNTRACKED([passport.id]),
        PLANNING_ERROR.ONE_OFF_TASKS_LISTED_TWICE([dentist.id]),
      ]),
    );
    expect(
      await prisma.plan.count({where: {userId, periodKey: NEXT_WEEK_KEY}}),
    ).toBe(0);
  });

  it("mcp:R11 mcp:R11-2 mcp:R12 mcp:R12-2 carries over only last week's unfinished one-offs and steps", async () => {
    const {passport, steps} = await createLastWeek();
    const loose = await createOneOff(userId, {title: 'Loose end'});
    await completeMatrixTask(userId, passport.id);
    await expect(
      createWeek(userId, {
        newTemplates: [RUN],
        carryOverOneOffTaskIds: [loose.id, passport.id],
      }),
    ).rejects.toThrow(
      PLANNING_ERROR.ONE_OFF_TASKS_NOT_IN_LAST_PLAN([loose.id, passport.id]),
    );

    await completeStep(steps[0]);
    const stepIds = steps.map(({id}) => id);
    await expect(
      createWeek(userId, {
        newTemplates: [RUN],
        carryOverProjectStepIds: stepIds,
      }),
    ).rejects.toThrow(PLANNING_ERROR.PROJECT_STEPS_NOT_IN_LAST_PLAN(stepIds));
  });

  it('mcp:R13 refuses a step named twice, to carry over or to add', async () => {
    const {steps} = await createLastWeek();
    const [lastWeekStep, upcomingStep] = steps;
    await expect(
      createWeek(userId, {
        carryOverProjectStepIds: [lastWeekStep.id, lastWeekStep.id],
        addProjectStepIds: [upcomingStep.id, upcomingStep.id],
      }),
    ).rejects.toThrow(
      PLANNING_ERROR.PROJECT_STEPS_LISTED_TWICE([
        lastWeekStep.id,
        upcomingStep.id,
      ]),
    );
  });

  it('mcp:R10 mcp:R10-3 refuses a template listed twice', async () => {
    await createLastWeek();
    const [{templateId}] = (await getPlanningContext(userId)).templates;
    await expect(
      createPlanFromSpec(
        userId,
        planSpecSchema.parse({
          templates: [
            {templateId, type: TaskType.DAILY, frequency: 1},
            {templateId, type: TaskType.WEEKLY, frequency: 1},
          ],
        }),
      ),
    ).rejects.toThrow(PLANNING_ERROR.TEMPLATES_LISTED_TWICE([templateId]));
  });
});

/** Marks a step done, as Claude does. */
const completeStep = ({id, projectId}: TaskItem) =>
  patchProject(
    userId,
    projectPatchSchema.parse({projectId, completeStepIds: [id]}),
  );

/** The id of the user's template with this title. */
const getTemplateId = async (title: string) =>
  (
    await prisma.taskTemplate.findFirstOrThrow({
      where: {userId, title},
      select: {id: true},
    })
  ).id;

describe('patchActivePlan', () => {
  it('mcp:PLAN-3 mcp:PLAN-3-4 mcp:RES-2 mcp:RES-2-1 removing a habit deletes its unfinished instances and keeps done ones', async () => {
    const {plan} = await createWeek(userId, {newTemplates: [RUN, REVIEW]});
    const reviewId = await getTemplateId('Review');
    const [firstReview] = await prisma.task.findMany({
      where: {userId, templateId: reviewId},
      orderBy: {instanceIndex: 'asc'},
    });
    await moveTasks(userId, [[firstReview.id, TaskStatus.DONE]]);

    const {changes, plan: patched} = await patch({
      planId: plan.planId,
      removeTemplateIds: [reviewId],
    });
    expect(patched.templates.map(({title}) => title)).toEqual(['Run']);
    expect(changes.removedTemplates).toEqual([{id: reviewId, title: 'Review'}]);
    expect(await countTasks({templateId: reviewId})).toBe(1);
    expect(
      await countTasks({templateId: reviewId, status: TaskStatus.DONE}),
    ).toBe(1);
  });

  it('mcp:PLAN-3 mcp:PLAN-3-3 mcp:RES-2 mcp:RES-2-1 a new frequency or type regenerates the unfinished instances', async () => {
    const {plan} = await createWeek(userId, {newTemplates: [REVIEW]});
    const reviewId = await getTemplateId('Review');
    const [firstReview] = await prisma.task.findMany({
      where: {userId, templateId: reviewId},
      orderBy: {instanceIndex: 'asc'},
    });
    await moveTasks(userId, [[firstReview.id, TaskStatus.DONE]]);

    const {changes, plan: patched} = await patch({
      planId: plan.planId,
      updateTemplates: [{templateId: reviewId, frequency: 3}],
    });
    expect(changes.modifiedTemplates).toEqual([
      {id: reviewId, title: 'Review'},
    ]);
    expect(patched.templates[0]).toMatchObject({frequency: 3, total: 3});
    const instances = await prisma.task.findMany({
      where: {userId, templateId: reviewId},
      orderBy: {instanceIndex: 'asc'},
      select: {instanceIndex: true, status: true},
    });
    expect(instances).toEqual([
      {instanceIndex: 0, status: TaskStatus.DONE},
      {instanceIndex: 1, status: TaskStatus.BACKLOG},
      {instanceIndex: 2, status: TaskStatus.BACKLOG},
    ]);

    const {plan: daily} = await patch({
      planId: plan.planId,
      updateTemplates: [{templateId: reviewId, type: TaskType.DAILY}],
    });
    expect(daily.templates[0]).toMatchObject({
      type: TaskType.DAILY,
      frequency: 3,
    });
  });

  it('mcp:PLAN-3 mcp:PLAN-3-1 mcp:PLAN-3-2 mcp:RES-2 mcp:RES-2-1 adds a new habit and an existing one in the same patch', async () => {
    const {plan} = await createWeek(userId, {newTemplates: [RUN, REVIEW]});
    const reviewId = await getTemplateId('Review');
    await patch({planId: plan.planId, removeTemplateIds: [reviewId]});

    const {changes, plan: patched} = await patch({
      planId: plan.planId,
      addTemplates: [
        {templateId: reviewId, type: TaskType.WEEKLY, frequency: 1},
      ],
      newTemplates: [newHabit('Stretch', TaskType.WEEKLY)],
    });
    expect(changes.addedTemplates.map(({title}) => title)).toEqual([
      'Review',
      'Stretch',
    ]);
    expect(patched.templates.map(({title}) => title).sort()).toEqual([
      'Review',
      'Run',
      'Stretch',
    ]);
    const {templates} = await getPlanningContext(userId);
    expect(templates.map(({title}) => title)).toContain('Stretch');
  });

  it('mcp:R2 mcp:R10 mcp:R10-1 rejects the whole patch when a template is already on the plan', async () => {
    const {plan} = await createWeek(userId, {newTemplates: [RUN]});
    const runId = await getTemplateId('Run');
    await expect(
      patch({
        planId: plan.planId,
        description: 'Never written',
        addTemplates: [{templateId: runId, type: TaskType.DAILY, frequency: 1}],
      }),
    ).rejects.toThrow(PLANNING_ERROR.TEMPLATES_ALREADY_IN_PLAN([runId]));
    const unchanged = await prisma.plan.findUniqueOrThrow({
      where: {id: plan.planId},
    });
    expect(unchanged.description).toBeNull();
  });

  it('mcp:R10 mcp:R10-2 mcp:R10-3 refuses a habit the plan does not run, or one named twice', async () => {
    const {plan} = await createWeek(userId, {newTemplates: [RUN, REVIEW]});
    const reviewId = await getTemplateId('Review');
    await patch({planId: plan.planId, removeTemplateIds: [reviewId]});
    const runId = await getTemplateId('Run');

    for (const change of [
      {updateTemplates: [{templateId: reviewId, frequency: 3}]},
      {removeTemplateIds: [reviewId]},
    ]) {
      await expect(patch({planId: plan.planId, ...change})).rejects.toThrow(
        PLANNING_ERROR.TEMPLATES_NOT_IN_PLAN([reviewId]),
      );
    }
    await expect(
      patch({
        planId: plan.planId,
        updateTemplates: [{templateId: runId, frequency: 3}],
        removeTemplateIds: [runId],
      }),
    ).rejects.toThrow(PLANNING_ERROR.TEMPLATES_LISTED_TWICE([runId]));
  });

  it("mcp:R9 refuses last week's plan id after the week rolled over", async () => {
    const {lastPlan} = await createLastWeek();
    await expect(
      patch({planId: lastPlan.planId, description: 'Too late'}),
    ).rejects.toThrow(PLANNING_ERROR.NO_ACTIVE_PLAN(lastPlan.planId));

    const {plan} = await createWeek(userId, {newTemplates: [RUN]});
    await expect(
      patch({planId: lastPlan.planId, description: 'Too late'}),
    ).rejects.toThrow(
      PLANNING_ERROR.NOT_ACTIVE_PLAN(lastPlan.planId, plan.planId),
    );
  });

  it('mcp:PLAN-4 mcp:PLAN-5 mcp:RES-2 mcp:RES-2-1 sends one-offs back to the matrix and moves steps on and off the week', async () => {
    const {steps} = await createProjectWithSteps(userId, 'Course', [
      'Unit 1',
      'Unit 2',
    ]);
    const passport = await createOneOff(userId, {title: 'Renew passport'});
    const {plan} = await createWeek(userId, {
      newTemplates: [RUN],
      addProjectStepIds: [steps[0].id],
    });
    await trackTaskThisWeek(userId, passport.id, TaskStatus.TODO);
    await moveTasks(userId, [[steps[0].id, TaskStatus.TODO]]);

    const {changes, plan: patched} = await patch({
      planId: plan.planId,
      removeOneOffTaskIds: [passport.id],
      removeProjectStepIds: [steps[0].id],
      addProjectStepIds: [steps[1].id],
    });
    expect(changes).toMatchObject({
      removedOneOffTasks: [{id: passport.id, title: 'Renew passport'}],
      removedProjectSteps: [{id: steps[0].id, title: 'Unit 1'}],
      addedProjectSteps: [{id: steps[1].id, title: 'Unit 2'}],
    });
    expect(patched.oneOffTasks).toEqual([]);
    expect(patched.projectSteps).toMatchObject([
      {stepId: steps[1].id, status: TaskStatus.BACKLOG},
    ]);
    expect(await readTask(passport.id)).toMatchObject({
      planId: null,
      status: TaskStatus.BACKLOG,
    });
    expect(await readTask(steps[0].id)).toEqual({
      planId: null,
      status: TaskStatus.BACKLOG,
      instanceIndex: 1,
    });
  });

  it("mcp:PLAN-4 mcp:RES-2 mcp:RES-2-1 puts untracked one-offs in the user's to-do while sending others back", async () => {
    const passport = await createOneOff(userId, {title: 'Renew passport'});
    const dentist = await createOneOff(userId, {title: 'Book dentist'});
    const {plan} = await createWeek(userId, {
      newTemplates: [RUN],
      addOneOffTaskIds: [passport.id],
    });

    const {changes, plan: patched} = await patch({
      planId: plan.planId,
      addOneOffTaskIds: [dentist.id],
      removeOneOffTaskIds: [passport.id],
    });
    expect(changes).toMatchObject({
      addedOneOffTasks: [{id: dentist.id, title: 'Book dentist'}],
      removedOneOffTasks: [{id: passport.id, title: 'Renew passport'}],
    });
    expect(patched.oneOffTasks).toEqual([
      expect.objectContaining({taskId: dentist.id, status: TaskStatus.TODO}),
    ]);
  });

  it('mcp:R11 mcp:R11-1 refuses to add a one-off that is already on the week or done', async () => {
    const passport = await createOneOff(userId, {title: 'Renew passport'});
    const taxes = await createOneOff(userId, {title: 'File tax extension'});
    const {plan} = await createWeek(userId, {
      newTemplates: [RUN],
      addOneOffTaskIds: [passport.id],
    });
    await completeMatrixTask(userId, taxes.id);

    await expect(
      patch({planId: plan.planId, addOneOffTaskIds: [passport.id, taxes.id]}),
    ).rejects.toThrow(
      PLANNING_ERROR.ONE_OFF_TASKS_NOT_UNTRACKED([passport.id, taxes.id]),
    );
  });

  it("mcp:R11 mcp:R11-3 mcp:R12 mcp:R12-3 takes off only this plan's unfinished one-offs and steps", async () => {
    const {steps} = await createProjectWithSteps(userId, 'Course', [
      'Unit 1',
      'Unit 2',
    ]);
    const loose = await createOneOff(userId, {title: 'Loose end'});
    const taxes = await createOneOff(userId, {title: 'File tax extension'});
    const {plan} = await createWeek(userId, {
      addOneOffTaskIds: [taxes.id],
      addProjectStepIds: [steps[0].id],
    });
    await moveTasks(userId, [
      [taxes.id, TaskStatus.DONE],
      [steps[0].id, TaskStatus.DONE],
    ]);

    const oneOffIds = [loose.id, taxes.id];
    await expect(
      patch({planId: plan.planId, removeOneOffTaskIds: oneOffIds}),
    ).rejects.toThrow(PLANNING_ERROR.ONE_OFF_TASKS_NOT_IN_PLAN(oneOffIds));
    const stepIds = steps.map(({id}) => id);
    await expect(
      patch({planId: plan.planId, removeProjectStepIds: stepIds}),
    ).rejects.toThrow(PLANNING_ERROR.PROJECT_STEPS_NOT_IN_PLAN(stepIds));
  });

  it('mcp:R12 mcp:R12-1 mcp:R13 adds only upcoming steps, and takes each step once', async () => {
    const {steps} = await createProjectWithSteps(userId, 'Course', [
      'Unit 1',
      'Unit 2',
    ]);
    const [weekStep, upcomingStep] = steps;
    const {plan} = await createWeek(userId, {
      addProjectStepIds: [weekStep.id],
    });

    await expect(
      patch({
        planId: plan.planId,
        addProjectStepIds: [weekStep.id, upcomingStep.id, upcomingStep.id],
        removeProjectStepIds: [weekStep.id],
      }),
    ).rejects.toThrow(
      PLANNING_ERROR.PATCH_REJECTED([
        PLANNING_ERROR.PROJECT_STEPS_LISTED_TWICE([
          upcomingStep.id,
          weekStep.id,
        ]),
        PLANNING_ERROR.PROJECT_STEPS_NOT_UPCOMING([weekStep.id]),
      ]),
    );
  });

  it('mcp:PLAN-1 mcp:PLAN-2 mcp:RES-2 changes the description and mode alone', async () => {
    const {steps} = await createProjectWithSteps(userId, 'Course', ['Unit 1']);
    const passport = await createOneOff(userId, {title: 'Renew passport'});
    const {plan} = await createWeek(userId, {
      newTemplates: [RUN],
      addOneOffTaskIds: [passport.id],
      addProjectStepIds: [steps[0].id],
    });

    // The list of changes has no place for either: only the plan shows them
    const noChanges = {
      addedTemplates: [],
      modifiedTemplates: [],
      removedTemplates: [],
      addedOneOffTasks: [],
      removedOneOffTasks: [],
      addedProjectSteps: [],
      removedProjectSteps: [],
    };

    const {changes: describing, plan: described} = await patch({
      planId: plan.planId,
      description: 'Deep work week',
    });
    expect(described).toEqual({...plan, description: 'Deep work week'});
    expect(describing).toEqual(noChanges);
    const {changes: switchingMode, plan: extreme} = await patch({
      planId: plan.planId,
      mode: PlanMode.EXTREME,
    });
    expect(switchingMode).toEqual(noChanges);
    expect(extreme).toEqual({...described, mode: PlanMode.EXTREME});
    const {plan: cleared} = await patch({
      planId: plan.planId,
      description: '',
    });
    expect(cleared).toEqual({...extreme, description: null});
  });
});

describe('whose data a call touches', () => {
  it("mcp:R5 refuses everything of another user's, and reads none of it", async () => {
    const otherUserId = newUserId();
    const {steps} = await createProjectWithSteps(otherUserId, 'Course', [
      'Unit 1',
    ]);
    const passport = await createOneOff(otherUserId, {title: 'Renew passport'});
    const {plan: theirPlan} = await createWeek(otherUserId, {
      newTemplates: [RUN],
    });
    const [{templateId}] = theirPlan.templates;
    const {plan} = await createWeek(userId, {newTemplates: [REVIEW]});
    const {planId} = plan;

    await expect(
      patch({planId: theirPlan.planId, description: 'Mine now'}),
    ).rejects.toThrow(PLANNING_ERROR.NOT_ACTIVE_PLAN(theirPlan.planId, planId));
    await expect(
      updateHabit(userId, {templateId, title: 'Mine now'}),
    ).rejects.toBeInstanceOf(TemplateNotFoundError);
    await expect(
      patch({
        planId,
        addTemplates: [{templateId, type: TaskType.DAILY, frequency: 1}],
      }),
    ).rejects.toBeInstanceOf(TemplateNotFoundError);
    await expect(
      patch({planId, addOneOffTaskIds: [passport.id]}),
    ).rejects.toThrow(
      PLANNING_ERROR.ONE_OFF_TASKS_NOT_UNTRACKED([passport.id]),
    );
    await expect(
      patch({planId, addProjectStepIds: [steps[0].id]}),
    ).rejects.toThrow(PLANNING_ERROR.PROJECT_STEPS_NOT_UPCOMING([steps[0].id]));

    expect(await getPlanningContext(userId)).toMatchObject({
      activePlan: plan,
      templates: [{title: 'Review'}],
      projects: [],
      oneOffTasks: [],
    });
    expect((await getPlanningContext(otherUserId)).activePlan).toEqual(
      theirPlan,
    );
  });
});

describe('updateHabit', () => {
  it('mcp:HAB-1 mcp:HAB-2 renames a habit; instances generated from now on use it', async () => {
    await createWeek(userId, {newTemplates: [RUN]});
    const runId = await getTemplateId('Run');
    const {habit} = await updateHabit(userId, {
      templateId: runId,
      title: 'Morning run',
      size: TaskSize.MEDIUM,
    });
    expect(habit).toEqual({
      templateId: runId,
      title: 'Morning run',
      description: RUN.description,
      size: TaskSize.MEDIUM,
      points: 3,
    });
    const {habit: described} = await updateHabit(userId, {
      templateId: runId,
      description: 'Before breakfast',
    });
    expect(described).toEqual({...habit, description: 'Before breakfast'});

    freezeTime(MOMENTS.THURSDAY_NOON);
    await getPlanningContext(userId);
    const readRuns = (day: string) =>
      prisma.task.findMany({
        where: {userId, forDate: new Date(day)},
        select: {title: true, points: true},
      });
    expect(await readRuns('2026-10-14')).toEqual([
      {title: 'Run', points: 2},
      {title: 'Run', points: 2},
    ]);
    expect(await readRuns('2026-10-15')).toEqual([
      {title: 'Morning run', points: 3},
      {title: 'Morning run', points: 3},
    ]);
  });

  it("refuses a template that isn't the user's", async () => {
    await expect(
      updateHabit(userId, {templateId: newUserId(), title: 'Ghost'}),
    ).rejects.toBeInstanceOf(TemplateNotFoundError);
  });
});
