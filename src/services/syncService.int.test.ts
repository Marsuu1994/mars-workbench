// Spec: design/specs/shared.md
import {beforeEach, describe, expect, it} from 'vitest';
import {prisma} from '@/lib/prisma';
import {PlanStatus} from '@/generated/prisma/client';
import {
  createPlanSchema,
  oneOffTasksPatchSchema,
  planPatchSchema,
  projectPatchSchema,
  updatePlanSchema,
} from '@/schemas';
import {
  PeriodType,
  PlanMode,
  PriorityQuadrant,
  TaskStatus,
  TaskType,
} from '@/utils/enums';
import {
  createOneOff,
  createProjectWithSteps,
  createWeek,
  moveTasks,
  moveTasksByTitle,
  newHabit,
  newUserId,
} from '../../test/factories';
import {MOMENTS, freezeTime} from '../../test/time';
import {fetchBoard} from './boardService';
import {
  completeMatrixTask,
  fetchPriorityMatrix,
  trackTaskThisWeek,
} from './matrixService';
import {patchOneOffTasks} from './oneOffPlanningService';
import {getPlanningContext, patchActivePlan} from './planningService';
import {
  createPlan,
  fetchEditPlanForm,
  fetchNewPlanForm,
  updatePlan,
} from './planService';
import {patchProject} from './projectPlanningService';
import {
  fetchProjectsPage,
  scheduleProjectStep,
  unscheduleProjectStep,
} from './projectService';
import {ensureSynced, runDailySync} from './syncService';

let userId: string;

beforeEach(() => {
  userId = newUserId();
  freezeTime(MOMENTS.MONDAY_NOON);
});

/** The user's daily habit tasks, by day: each one's day and status. */
const listDailies = async () => {
  const dailies = await prisma.task.findMany({
    where: {userId, type: TaskType.DAILY},
    orderBy: [{forDate: 'asc'}, {status: 'asc'}],
    select: {forDate: true, status: true},
  });
  return dailies.map(({forDate, status}) => [
    forDate?.toISOString().slice(0, 10),
    status,
  ]);
};

/** Every task of the user that isn't a daily habit's: its title and status. */
const listOtherTasks = async () => {
  const tasks = await prisma.task.findMany({
    where: {userId, type: {not: TaskType.DAILY}},
    orderBy: [{title: 'asc'}, {status: 'asc'}],
    select: {title: true, status: true, planId: true},
  });
  return tasks.map(({title, status, planId}) => [title, status, planId]);
};

/** The user's plans and tasks, each with when it was last written. */
const readEverything = () =>
  Promise.all([
    prisma.plan.findMany({where: {userId}}),
    prisma.task.findMany({where: {userId}, orderBy: {id: 'asc'}}),
  ]);

const readPlanStatus = async (planId: string) => {
  const {status} = await prisma.plan.findUniqueOrThrow({where: {id: planId}});
  return status;
};

/**
 * A week with every kind of task: a daily and a weekly habit's three each, a
 * project's two steps (one in Todo, one in the backlog) and a one-off in Todo.
 */
const createMixedWeek = async () => {
  const {steps} = await createProjectWithSteps(userId, 'Course', [
    'Unit 1',
    'Unit 2',
  ]);
  const passport = await createOneOff(userId, {title: 'Renew passport'});
  const {plan} = await createWeek(userId, {
    newTemplates: [
      newHabit('Run', TaskType.DAILY, 3),
      newHabit('Review', TaskType.WEEKLY, 3),
    ],
    addProjectStepIds: steps.map(({id}) => id),
  });
  await trackTaskThisWeek(userId, passport.id, TaskStatus.TODO);
  await moveTasksByTitle(userId, plan.planId, [['Unit 1', TaskStatus.TODO]]);
  return plan;
};

describe('what the sync finds', () => {
  it('shared:ST-1 gives no plan to a user who has none, and writes nothing', async () => {
    await createOneOff(userId, {title: 'Renew passport'});
    const before = await readEverything();

    expect(await ensureSynced(userId)).toBeNull();
    expect(await readEverything()).toEqual(before);
  });

  it("shared:ST-2 shared:DAILY-2 shared:DAILY-5 the first visit of a day gives the plan, with today's tasks in the backlog and none for a day missed", async () => {
    const {plan} = await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY, 2)],
    });
    freezeTime(MOMENTS.WEDNESDAY_NOON);

    expect((await ensureSynced(userId))?.id).toBe(plan.planId);
    expect(await listDailies()).toEqual([
      ['2026-10-12', TaskStatus.EXPIRED],
      ['2026-10-12', TaskStatus.EXPIRED],
      // Tuesday has none: the sync didn't run that day
      ['2026-10-14', TaskStatus.BACKLOG],
      ['2026-10-14', TaskStatus.BACKLOG],
    ]);
  });

  it('shared:ST-3 a later visit the same day gives the plan and writes nothing, and so does any visit on the day the plan was made', async () => {
    const {plan} = await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY, 2)],
    });
    const planMade = await readEverything();
    freezeTime(MOMENTS.MONDAY_EVENING);
    expect((await ensureSynced(userId))?.id).toBe(plan.planId);
    expect(await readEverything()).toEqual(planMade);

    freezeTime(MOMENTS.WEDNESDAY_NOON);
    await ensureSynced(userId);
    const firstVisit = await readEverything();
    freezeTime(MOMENTS.WEDNESDAY_EVENING);
    expect((await ensureSynced(userId))?.id).toBe(plan.planId);
    expect(await readEverything()).toEqual(firstVisit);
  });
});

describe('a new day', () => {
  it("shared:DAILY-1 an earlier day's unfinished tasks expire, from the backlog and from Todo; the done one stays done", async () => {
    await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY, 3)],
    });
    const [done, pulled] = await prisma.task.findMany({where: {userId}});
    await moveTasks(userId, [
      [done.id, TaskStatus.DONE],
      [pulled.id, TaskStatus.TODO],
    ]);
    freezeTime(MOMENTS.WEDNESDAY_NOON);
    await ensureSynced(userId);

    expect(await listDailies()).toEqual([
      ['2026-10-12', TaskStatus.DONE],
      ['2026-10-12', TaskStatus.EXPIRED],
      ['2026-10-12', TaskStatus.EXPIRED],
      ['2026-10-14', TaskStatus.BACKLOG],
      ['2026-10-14', TaskStatus.BACKLOG],
      ['2026-10-14', TaskStatus.BACKLOG],
    ]);
  });

  it('shared:DAILY-1 shared:DAILY-3 shared:DAILY-3-1 on a Normal weekend the unfinished tasks expire and no new ones come', async () => {
    await createWeek(userId, {
      mode: PlanMode.NORMAL,
      newTemplates: [newHabit('Run', TaskType.DAILY)],
    });
    for (const moment of [MOMENTS.SATURDAY_NOON, MOMENTS.SUNDAY_NOON]) {
      freezeTime(moment);
      await ensureSynced(userId);
      expect(await listDailies()).toEqual([['2026-10-12', TaskStatus.EXPIRED]]);
    }
  });

  it('shared:DAILY-3 shared:DAILY-3-2 on an Extreme weekend daily habits get their tasks', async () => {
    await createWeek(userId, {
      mode: PlanMode.EXTREME,
      newTemplates: [newHabit('Run', TaskType.DAILY)],
    });
    freezeTime(MOMENTS.SATURDAY_NOON);
    await ensureSynced(userId);
    freezeTime(MOMENTS.SUNDAY_NOON);
    await ensureSynced(userId);

    expect(await listDailies()).toEqual([
      ['2026-10-12', TaskStatus.EXPIRED],
      ['2026-10-17', TaskStatus.EXPIRED],
      ['2026-10-18', TaskStatus.BACKLOG],
    ]);
  });

  it('shared:DAILY-4 weekly habit tasks, steps and one-offs stay as they are', async () => {
    const {planId} = await createMixedWeek();
    freezeTime(MOMENTS.WEDNESDAY_NOON);
    await ensureSynced(userId);

    expect(await listOtherTasks()).toEqual([
      ['Renew passport', TaskStatus.TODO, planId],
      ['Review', TaskStatus.BACKLOG, planId],
      ['Review', TaskStatus.BACKLOG, planId],
      ['Review', TaskStatus.BACKLOG, planId],
      ['Unit 1', TaskStatus.TODO, planId],
      ['Unit 2', TaskStatus.BACKLOG, planId],
    ]);
  });
});

describe("the week's end", () => {
  it('shared:ST-4 shared:WEEK-1 shared:WEEK-2 shared:WEEK-3 closes the week and gives no plan: habit tasks expire, one-offs and steps wait', async () => {
    const {planId} = await createMixedWeek();
    await moveTasksByTitle(userId, planId, [
      ['Run', TaskStatus.DONE],
      ['Review', TaskStatus.DONE],
    ]);
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);

    expect(await ensureSynced(userId)).toBeNull();
    expect(await readPlanStatus(planId)).toBe(PlanStatus.PENDING_UPDATE);
    expect(await listDailies()).toEqual([
      ['2026-10-12', TaskStatus.DONE],
      ['2026-10-12', TaskStatus.EXPIRED],
      ['2026-10-12', TaskStatus.EXPIRED],
    ]);
    expect(await listOtherTasks()).toEqual([
      ['Renew passport', TaskStatus.TODO, planId],
      ['Review', TaskStatus.DONE, planId],
      ['Review', TaskStatus.EXPIRED, planId],
      ['Review', TaskStatus.EXPIRED, planId],
      ['Unit 1', TaskStatus.TODO, planId],
      ['Unit 2', TaskStatus.BACKLOG, planId],
    ]);
  });
});

describe('the rules', () => {
  it('shared:R1 late on Sunday in Los Angeles is still Sunday and still this week; the week is over at midnight there', async () => {
    const {plan} = await createWeek(userId, {
      mode: PlanMode.EXTREME,
      newTemplates: [newHabit('Run', TaskType.DAILY)],
    });
    // Already Monday in UTC
    freezeTime(MOMENTS.SUNDAY_LATE);
    expect((await ensureSynced(userId))?.id).toBe(plan.planId);
    expect((await listDailies()).at(-1)).toEqual([
      '2026-10-18',
      TaskStatus.BACKLOG,
    ]);

    freezeTime(MOMENTS.NEXT_MONDAY_MIDNIGHT);
    expect(await ensureSynced(userId)).toBeNull();
  });

  it("shared:R2 two syncs at the same moment make today's tasks once", async () => {
    const {plan} = await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY, 2)],
    });
    freezeTime(MOMENTS.WEDNESDAY_NOON);
    // Two pages that both found the day not synced yet
    const today = new Date(2026, 9, 14);
    await Promise.all([
      runDailySync(userId, plan.planId, today),
      runDailySync(userId, plan.planId, today),
    ]);

    expect(await listDailies()).toEqual([
      ['2026-10-12', TaskStatus.EXPIRED],
      ['2026-10-12', TaskStatus.EXPIRED],
      ['2026-10-14', TaskStatus.BACKLOG],
      ['2026-10-14', TaskStatus.BACKLOG],
    ]);
  });
});

describe('when it runs', () => {
  /** One user's ended week, and what a page or Claude can act on in it. */
  const createEndedWeek = async () => {
    freezeTime(MOMENTS.MONDAY_NOON);
    const user = newUserId();
    const {id: projectId, steps} = await createProjectWithSteps(
      user,
      'Course',
      ['Unit 1', 'Unit 2'],
    );
    const oneOff = await createOneOff(user, {title: 'Renew passport'});
    const {plan} = await createWeek(user, {
      newTemplates: [newHabit('Run', TaskType.WEEKLY)],
      addProjectStepIds: [steps[0].id],
    });
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);
    return {
      user,
      planId: plan.planId,
      templateId: plan.templates[0].templateId,
      projectId,
      scheduledStepId: steps[0].id,
      upcomingStepId: steps[1].id,
      oneOffId: oneOff.id,
    };
  };
  type EndedWeek = Awaited<ReturnType<typeof createEndedWeek>>;

  /**
   * Where last week's plan stands after each of these is the first thing to
   * happen in the new week, each for a user of its own.
   */
  const readPlanStatusAfterEach = async (
    firstCalls: Record<string, (week: EndedWeek) => Promise<unknown>>,
  ) => {
    const statusByCall: Record<string, PlanStatus> = {};
    for (const [name, call] of Object.entries(firstCalls)) {
      const week = await createEndedWeek();
      // Some refuse, now that the week is over: only the sync matters here
      await call(week).catch(() => undefined);
      statusByCall[name] = await readPlanStatus(week.planId);
    }
    return statusByCall;
  };

  it('shared:RUN-1 shared:RUN-1-1 before the board, the matrix, Projects or a plan page shows', async () => {
    expect(
      await readPlanStatusAfterEach({
        board: ({user}) => fetchBoard(user),
        matrix: ({user}) => fetchPriorityMatrix(user),
        projects: ({user}) => fetchProjectsPage(user),
        newPlan: ({user}) => fetchNewPlanForm(user),
        editPlan: ({user, planId}) => fetchEditPlanForm(user, planId),
      }),
    ).toEqual({
      board: PlanStatus.PENDING_UPDATE,
      matrix: PlanStatus.PENDING_UPDATE,
      projects: PlanStatus.PENDING_UPDATE,
      newPlan: PlanStatus.PENDING_UPDATE,
      editPlan: PlanStatus.PENDING_UPDATE,
    });
  });

  it('shared:RUN-1 shared:RUN-1-3 before the matrix tracks or finishes a one-off', async () => {
    expect(
      await readPlanStatusAfterEach({
        track: ({user, oneOffId}) =>
          trackTaskThisWeek(user, oneOffId, TaskStatus.TODO),
        finish: ({user, oneOffId}) => completeMatrixTask(user, oneOffId),
      }),
    ).toEqual({
      track: PlanStatus.PENDING_UPDATE,
      finish: PlanStatus.PENDING_UPDATE,
    });
  });

  it('shared:RUN-1 shared:RUN-1-4 before Projects puts a step on the week or takes one back', async () => {
    expect(
      await readPlanStatusAfterEach({
        schedule: ({user, upcomingStepId}) =>
          scheduleProjectStep(user, upcomingStepId),
        takeBack: ({user, scheduledStepId}) =>
          unscheduleProjectStep(user, scheduledStepId),
      }),
    ).toEqual({
      schedule: PlanStatus.PENDING_UPDATE,
      takeBack: PlanStatus.PENDING_UPDATE,
    });
  });

  it('shared:RUN-1 shared:RUN-1-5 before a plan page saves', async () => {
    expect(
      await readPlanStatusAfterEach({
        create: ({user, templateId}) =>
          createPlan(
            user,
            createPlanSchema.parse({
              periodType: PeriodType.WEEKLY,
              templates: [{templateId, type: TaskType.WEEKLY, frequency: 1}],
            }),
          ),
        update: ({user, planId}) =>
          updatePlan(
            user,
            planId,
            updatePlanSchema.parse({description: 'Late'}),
          ),
      }),
    ).toEqual({
      // Closed by the sync, then completed by the plan that follows it
      create: PlanStatus.COMPLETED,
      update: PlanStatus.PENDING_UPDATE,
    });
  });

  it('shared:RUN-1 shared:RUN-1-6 before Claude reads the planning context, or changes a plan, a project or one-offs', async () => {
    expect(
      await readPlanStatusAfterEach({
        readContext: ({user}) => getPlanningContext(user),
        createPlan: ({user}) =>
          createWeek(user, {newTemplates: [newHabit('Read', TaskType.WEEKLY)]}),
        updatePlan: ({user, planId}) =>
          patchActivePlan(
            user,
            planPatchSchema.parse({planId, description: 'Late'}),
          ),
        updateProject: ({user, projectId}) =>
          patchProject(
            user,
            projectPatchSchema.parse({projectId, title: 'Biology'}),
          ),
        updateOneOffs: ({user, oneOffId}) =>
          patchOneOffTasks(
            user,
            oneOffTasksPatchSchema.parse({
              reprioritizeTasks: [
                {taskId: oneOffId, quadrant: PriorityQuadrant.SCHEDULE},
              ],
            }),
          ),
      }),
    ).toEqual({
      readContext: PlanStatus.PENDING_UPDATE,
      createPlan: PlanStatus.COMPLETED,
      updatePlan: PlanStatus.PENDING_UPDATE,
      updateProject: PlanStatus.PENDING_UPDATE,
      updateOneOffs: PlanStatus.PENDING_UPDATE,
    });
  });
});
