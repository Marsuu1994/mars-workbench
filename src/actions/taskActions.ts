'use server';

import {revalidatePath} from 'next/cache';
import {getTranslations} from 'next-intl/server';
import {updateTaskStatusSchema, createAdhocTaskSchema} from '../schemas';
import {moveBoardTask} from '../services/boardService';
import {addMatrixTask} from '../services/matrixService';
import {TaskType} from '../utils/enums';
import {getCurrentUserId} from '@/lib/auth/getCurrentUserId';

export async function updateTaskStatusAction(taskId: string, input: unknown) {
  const parsed = updateTaskStatusSchema.safeParse(input);
  if (!parsed.success) return {error: parsed.error.flatten()};

  const userId = await getCurrentUserId();
  const result = await moveBoardTask(userId, taskId, parsed.data.status);
  if ('error' in result) {
    const t = await getTranslations('Errors');
    return {error: {formErrors: [t(result.error)], fieldErrors: {}}};
  }
  const {task} = result;

  revalidatePath('/kanban');
  // Only AD_HOC tasks appear on the matrix (e.g. a tracked task marked DONE
  // disappears from it) — don't invalidate it for every board move.
  if (task.type === TaskType.AD_HOC) {
    revalidatePath('/kanban/priorities');
  }
  return {data: task};
}

/**
 * Add a one-off (priorities:A7): creates an unassigned matrix task (planId = null,
 * status = BACKLOG) in the given quadrant. Tasks reach the board only via
 * tracking (priorities:A4, trackTaskAction).
 */
export async function createAdhocTaskAction(input: unknown) {
  const parsed = createAdhocTaskSchema.safeParse(input);
  if (!parsed.success) return {error: parsed.error.flatten()};

  const userId = await getCurrentUserId();
  const task = await addMatrixTask(userId, parsed.data);

  revalidatePath('/kanban/priorities');
  return {data: task};
}
