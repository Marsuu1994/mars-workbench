/** design/specs/plan.md › Update Plan Flow: what the form's save carries. */
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {page} from 'vitest/browser';
import {
  countIncompleteByTemplateAction,
  updatePlanAction,
} from '@/actions/planActions';
import {TaskType} from '@/utils/enums';
import {
  PLAN_INITIAL_TEMPLATES,
  PLAN_TEMPLATES,
} from '@/app/design/scenarios/plan/fixtures';
import {renderPage} from '../../../../test/component/renderPage';
import {PlanForm} from './PlanForm';

vi.mock('@/actions/planActions', () => ({
  createPlanAction: vi.fn(),
  updatePlanAction: vi.fn(),
  countIncompleteByTemplateAction: vi.fn(),
}));
vi.mock('@/actions/templateActions', () => ({
  createTaskTemplateAction: vi.fn(),
  updateTaskTemplateAction: vi.fn(),
}));
vi.mock('@/actions/taskActions', () => ({createAdhocTaskAction: vi.fn()}));

const PLAN_ID = 'scn-plan';
/** On the plan from the start: LeetCode daily, the gym three times a week. */
const [LEETCODE, GYM] = PLAN_INITIAL_TEMPLATES;
const READ_TITLE = 'Read 30 pages';

beforeEach(() => {
  vi.mocked(countIncompleteByTemplateAction).mockResolvedValue({});
  vi.mocked(updatePlanAction).mockReset();
});

describe('Update Plan Flow', () => {
  it('saves only the habits the user changed', async () => {
    await renderPage(
      <PlanForm
        mode="edit"
        planId={PLAN_ID}
        templates={PLAN_TEMPLATES}
        initialPlanTemplates={[
          ...PLAN_INITIAL_TEMPLATES,
          {templateId: 'tpl-journal', type: TaskType.DAILY, frequency: 1},
        ]}
      />,
    );

    // Adds a habit, removes one and gives one more a week; the journal stays
    await page.getByText(READ_TITLE).click();
    await page.getByText('Solve LeetCode problems').click();
    await page
      .getByRole('button', {name: /^Go to gym/})
      .getByRole('button', {name: 'Increase frequency'})
      .click();
    await page.getByRole('button', {name: 'Update Plan'}).click();
    await page.getByRole('button', {name: 'Confirm & Regenerate'}).click();

    await expect
      .poll(() => vi.mocked(updatePlanAction).mock.lastCall)
      .toEqual([
        PLAN_ID,
        expect.objectContaining({
          changedTemplates: [
            {templateId: 'tpl-read', type: TaskType.DAILY, frequency: 1},
            {...GYM, frequency: GYM.frequency + 1},
          ],
          removeTemplateIds: [LEETCODE.templateId],
        }),
      ]);
  });
});
