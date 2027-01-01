// Spec: design/specs/priorities.md
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {revalidatePath} from 'next/cache';
import {getCurrentUserId} from '@/lib/auth/getCurrentUserId';
import {PriorityQuadrant, TaskStatus, TaskType} from '@/utils/enums';
import {
  createOneOff,
  createWeek,
  newHabit,
  newUserId,
} from '../../test/factories';
import {MOMENTS, freezeTime} from '../../test/time';
import {
  completeTaskAction,
  trackTaskAction,
  undoCompleteTaskAction,
  updateTaskQuadrantAction,
} from './matrixActions';

// An action's two edges outside the database: who is signed in, and which
// pages Next reloads once the action returns
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}));
vi.mock('@/lib/auth/getCurrentUserId', () => ({getCurrentUserId: vi.fn()}));

const MATRIX = ['/kanban/priorities'];
const BOARD = ['/kanban'];

let userId: string;

beforeEach(() => {
  userId = newUserId();
  vi.mocked(getCurrentUserId).mockResolvedValue(userId);
  vi.mocked(revalidatePath).mockClear();
  freezeTime(MOMENTS.MONDAY_NOON);
});

/** The pages reloaded since the last call. */
const takeReloads = () => {
  const reloads = [...vi.mocked(revalidatePath).mock.calls];
  vi.mocked(revalidatePath).mockClear();
  return reloads;
};

describe('the matrix actions', () => {
  it('priorities:MV-8 each reloads the matrix, and tracking, Done and Undo reload the board too', async () => {
    await createWeek(userId, {newTemplates: [newHabit('Run', TaskType.DAILY)]});
    const {id} = await createOneOff(userId, {title: 'Renew passport'});

    expect(
      await updateTaskQuadrantAction(id, {quadrant: PriorityQuadrant.SCHEDULE}),
    ).toMatchObject({data: {quadrant: PriorityQuadrant.SCHEDULE}});
    expect(takeReloads()).toEqual([MATRIX]);

    expect(await trackTaskAction(id, {status: TaskStatus.TODO})).toMatchObject({
      data: {status: TaskStatus.TODO},
    });
    expect(takeReloads()).toEqual([BOARD, MATRIX]);

    expect(await completeTaskAction(id)).toMatchObject({
      data: {status: TaskStatus.DONE},
    });
    expect(takeReloads()).toEqual([BOARD, MATRIX]);

    expect(
      await undoCompleteTaskAction(id, {
        status: TaskStatus.TODO,
        detach: false,
      }),
    ).toMatchObject({data: {status: TaskStatus.TODO}});
    expect(takeReloads()).toEqual([BOARD, MATRIX]);
  });
});
