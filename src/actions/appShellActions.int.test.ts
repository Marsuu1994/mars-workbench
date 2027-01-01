// Spec: design/specs/shared.md
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {getSessionClaims} from '@/lib/auth/getSessionClaims';
import {TaskType} from '@/utils/enums';
import {createWeek, newHabit, newUserId} from '../../test/factories';
import {MOMENTS, freezeTime} from '../../test/time';
import {getAppShellAction} from './appShellActions';

// The action's one edge outside the database: who is signed in
vi.mock('@/lib/auth/getSessionClaims', () => ({getSessionClaims: vi.fn()}));

let userId: string;

beforeEach(() => {
  userId = newUserId();
  vi.mocked(getSessionClaims).mockResolvedValue({
    sub: userId,
  } as Awaited<ReturnType<typeof getSessionClaims>>);
  freezeTime(MOMENTS.MONDAY_NOON);
});

describe('getAppShellAction', () => {
  it("shared:RUN-1 shared:RUN-1-2 the sidebar and the dock get this week's plan for their Plan link, and none once its week is over", async () => {
    const {plan} = await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.WEEKLY)],
    });
    expect((await getAppShellAction()).activePlanId).toBe(plan.planId);

    freezeTime(MOMENTS.NEXT_MONDAY_NOON);
    expect((await getAppShellAction()).activePlanId).toBeNull();
  });
});
