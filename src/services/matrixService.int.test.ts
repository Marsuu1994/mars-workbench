// Spec: design/specs/board.md
// Spec: design/specs/priorities.md
import {beforeEach, describe, expect, it} from 'vitest';
import {prisma} from '@/lib/prisma';
import {moveBoardTask} from '@/services/boardService';
import {PriorityQuadrant, TaskSize, TaskStatus, TaskType} from '@/utils/enums';
import {
  createOneOff,
  createWeek,
  newHabit,
  newUserId,
} from '../../test/factories';
import {MOMENTS, freezeTime} from '../../test/time';
import {
  addMatrixTask,
  completeMatrixTask,
  fetchPriorityMatrix,
  reprioritizeMatrixTask,
  trackTaskThisWeek,
  undoCompleteMatrixTask,
} from './matrixService';

let userId: string;

beforeEach(() => {
  userId = newUserId();
  freezeTime(MOMENTS.WEDNESDAY_NOON);
});

const createActiveWeek = () =>
  createWeek(userId, {newTemplates: [newHabit('Run', TaskType.DAILY)]});

const createPassport = () =>
  createOneOff(userId, {
    title: 'Renew passport',
    quadrant: PriorityQuadrant.SCHEDULE,
  });

/** A one-off tracked in a week, and the week's plan. */
const createTrackedPassport = async () => {
  const passport = await createPassport();
  const {plan} = await createActiveWeek();
  await trackTaskThisWeek(userId, passport.id, TaskStatus.TODO);
  return {passport, plan};
};

const readTask = (taskId: string) =>
  prisma.task.findUniqueOrThrow({
    where: {id: taskId},
    select: {planId: true, status: true, quadrant: true, doneAt: true},
  });

const NOT_FOUND = {error: 'taskNotFound'};

describe('fetchPriorityMatrix', () => {
  it("priorities:ST-1 priorities:MX-1 sends this week's plan and every one-off that isn't done, tracked or not", async () => {
    const {passport, plan} = await createTrackedPassport();
    const dentist = await createOneOff(userId, {title: 'Call dentist'});
    const done = await createOneOff(userId, {title: 'Return package'});
    await completeMatrixTask(userId, done.id);
    await createOneOff(newUserId(), {title: "Someone else's"});

    const {tasks, activePlan} = await fetchPriorityMatrix(userId);
    expect(tasks.map(({id}) => id).sort()).toEqual(
      [passport.id, dentist.id].sort(),
    );
    expect(activePlan).toEqual({id: plan.planId, periodKey: plan.periodKey});
  });

  it('priorities:ST-2 sends the one-offs and no plan to a user who never made one', async () => {
    const passport = await createPassport();
    expect(await fetchPriorityMatrix(userId)).toEqual({
      tasks: [expect.objectContaining({id: passport.id})],
      activePlan: null,
    });
  });

  it("priorities:ST-2 priorities:MX-1 once the week is over, sends no plan, and the one-offs left on last week's", async () => {
    const {passport, plan} = await createTrackedPassport();
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);
    expect(await fetchPriorityMatrix(userId)).toEqual({
      tasks: [expect.objectContaining({id: passport.id, planId: plan.planId})],
      activePlan: null,
    });
  });

  it('priorities:MX-4 sends the oldest first, and by id those made at the same moment', async () => {
    freezeTime(MOMENTS.THURSDAY_NOON);
    const latest = await createOneOff(userId, {title: 'Latest'});
    freezeTime(MOMENTS.WEDNESDAY_NOON);
    const sameMoment = await Promise.all(
      ['One', 'Two', 'Three', 'Four'].map(title =>
        createOneOff(userId, {title}),
      ),
    );
    freezeTime(MOMENTS.MONDAY_NOON);
    const oldest = await createOneOff(userId, {title: 'Oldest'});

    const {tasks} = await fetchPriorityMatrix(userId);
    expect(tasks.map(({id}) => id)).toEqual([
      oldest.id,
      ...sameMoment.map(({id}) => id).sort(),
      latest.id,
    ]);
  });
});

describe('addMatrixTask', () => {
  it('priorities:MV-5 puts the one-off in its quadrant, on no week, even with a plan', async () => {
    await createActiveWeek();
    const {id} = await addMatrixTask(userId, {
      title: 'Water the plants',
      size: TaskSize.SMALL,
      quadrant: PriorityQuadrant.SQUEEZE_IN,
    });
    expect(await readTask(id)).toEqual({
      planId: null,
      status: TaskStatus.BACKLOG,
      quadrant: PriorityQuadrant.SQUEEZE_IN,
      doneAt: null,
    });
  });
});

describe('reprioritizeMatrixTask', () => {
  it('priorities:MV-1 changes the quadrant alone: a tracked one-off stays on the week', async () => {
    const {passport, plan} = await createTrackedPassport();
    await reprioritizeMatrixTask(
      userId,
      passport.id,
      PriorityQuadrant.DO_FIRST,
    );
    expect(await readTask(passport.id)).toEqual({
      planId: plan.planId,
      status: TaskStatus.TODO,
      quadrant: PriorityQuadrant.DO_FIRST,
      doneAt: null,
    });
  });
});

describe('trackTaskThisWeek', () => {
  it("priorities:R1 refuses with no plan, and once the plan's week has ended", async () => {
    const passport = await createPassport();
    const track = () => trackTaskThisWeek(userId, passport.id, TaskStatus.TODO);
    expect(await track()).toEqual({error: 'noActivePlan'});

    await createActiveWeek();
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);
    expect(await track()).toEqual({error: 'noActivePlan'});
    expect(await readTask(passport.id)).toMatchObject({
      planId: null,
      status: TaskStatus.BACKLOG,
    });
  });

  it('board:BL-1 priorities:MV-2 puts the one-off on the board, in Todo, in the same quadrant', async () => {
    const {passport, plan} = await createTrackedPassport();
    expect(await readTask(passport.id)).toEqual({
      planId: plan.planId,
      status: TaskStatus.TODO,
      quadrant: PriorityQuadrant.SCHEDULE,
      doneAt: null,
    });
  });

  it('priorities:R2 refuses a one-off that is already tracked', async () => {
    const {passport} = await createTrackedPassport();
    expect(
      await trackTaskThisWeek(userId, passport.id, TaskStatus.TODO),
    ).toEqual(NOT_FOUND);
  });
});

describe('completing from the matrix', () => {
  it("priorities:MV-3 priorities:MV-3-1 priorities:MV-4 credits a one-off on no week to this week's plan, and undo takes it off again", async () => {
    const passport = await createPassport();
    const {plan} = await createActiveWeek();

    await completeMatrixTask(userId, passport.id);
    expect(await readTask(passport.id)).toMatchObject({
      status: TaskStatus.DONE,
      planId: plan.planId,
      doneAt: new Date(MOMENTS.WEDNESDAY_NOON),
    });
    await undoCompleteMatrixTask(userId, passport.id, {
      status: TaskStatus.BACKLOG,
      detach: true,
    });
    expect(await readTask(passport.id)).toMatchObject({
      status: TaskStatus.BACKLOG,
      planId: null,
      doneAt: null,
    });
  });

  it('priorities:MV-3 priorities:MV-3-2 finishes a one-off with no plan at all, on no week', async () => {
    const passport = await createPassport();
    await completeMatrixTask(userId, passport.id);
    expect(await readTask(passport.id)).toMatchObject({
      status: TaskStatus.DONE,
      planId: null,
      doneAt: new Date(MOMENTS.WEDNESDAY_NOON),
    });
  });

  it('priorities:MV-3 priorities:MV-3-3 priorities:MV-4 a tracked one-off stays on its week, done and undone', async () => {
    const {passport, plan} = await createTrackedPassport();
    await completeMatrixTask(userId, passport.id);
    expect(await readTask(passport.id)).toMatchObject({
      status: TaskStatus.DONE,
      planId: plan.planId,
    });

    await undoCompleteMatrixTask(userId, passport.id, {
      status: TaskStatus.TODO,
      detach: false,
    });
    expect(await readTask(passport.id)).toMatchObject({
      status: TaskStatus.TODO,
      planId: plan.planId,
      doneAt: null,
    });
  });

  it("priorities:MV-3 priorities:MV-3-4 a one-off still on last week's plan is finished there", async () => {
    const {passport, plan} = await createTrackedPassport();
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);
    await completeMatrixTask(userId, passport.id);
    expect(await readTask(passport.id)).toMatchObject({
      status: TaskStatus.DONE,
      planId: plan.planId,
      doneAt: new Date(MOMENTS.NEXT_MONDAY_NOON),
    });
  });
});

describe('what the server refuses', () => {
  it("priorities:R3 never changes another user's one-off", async () => {
    await createActiveWeek();
    const ownerId = newUserId();
    const theirs = await createOneOff(ownerId, {
      title: 'Not yours',
      quadrant: PriorityQuadrant.SCHEDULE,
    });
    expect(
      await reprioritizeMatrixTask(
        userId,
        theirs.id,
        PriorityQuadrant.DO_FIRST,
      ),
    ).toEqual(NOT_FOUND);
    expect(await trackTaskThisWeek(userId, theirs.id, TaskStatus.TODO)).toEqual(
      NOT_FOUND,
    );
    expect(await completeMatrixTask(userId, theirs.id)).toEqual(NOT_FOUND);

    await completeMatrixTask(ownerId, theirs.id);
    expect(
      await undoCompleteMatrixTask(userId, theirs.id, {
        status: TaskStatus.BACKLOG,
        detach: true,
      }),
    ).toEqual(NOT_FOUND);
    expect(await readTask(theirs.id)).toMatchObject({
      status: TaskStatus.DONE,
      quadrant: PriorityQuadrant.SCHEDULE,
    });
  });

  it('priorities:R4 never reprioritizes, tracks or finishes again a one-off that is done', async () => {
    const passport = await createPassport();
    await completeMatrixTask(userId, passport.id);
    const finished = await readTask(passport.id);

    await createActiveWeek();
    freezeTime(MOMENTS.THURSDAY_NOON);
    expect(
      await reprioritizeMatrixTask(
        userId,
        passport.id,
        PriorityQuadrant.DO_FIRST,
      ),
    ).toEqual(NOT_FOUND);
    expect(
      await trackTaskThisWeek(userId, passport.id, TaskStatus.TODO),
    ).toEqual(NOT_FOUND);
    expect(await completeMatrixTask(userId, passport.id)).toEqual(NOT_FOUND);
    expect(await readTask(passport.id)).toEqual(finished);
  });

  it("priorities:R7 the board can't move a done one-off out of Done; an undo brings it back", async () => {
    const {passport} = await createTrackedPassport();
    await completeMatrixTask(userId, passport.id);
    expect(await moveBoardTask(userId, passport.id, TaskStatus.TODO)).toEqual(
      NOT_FOUND,
    );
    expect((await fetchPriorityMatrix(userId)).tasks).toEqual([]);

    await undoCompleteMatrixTask(userId, passport.id, {
      status: TaskStatus.TODO,
      detach: false,
    });
    expect((await fetchPriorityMatrix(userId)).tasks).toEqual([
      expect.objectContaining({id: passport.id}),
    ]);
  });

  it('priorities:R8 an undo never puts a one-off on a week', async () => {
    const passport = await createPassport();
    await completeMatrixTask(userId, passport.id);
    await createActiveWeek();
    await undoCompleteMatrixTask(userId, passport.id, {
      status: TaskStatus.TODO,
      detach: false,
    });
    expect((await readTask(passport.id)).planId).toBeNull();
  });
});
