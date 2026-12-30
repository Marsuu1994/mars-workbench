/**
 * design/specs/priorities.md: a matrix card's Move-to popover (desktop).
 */
import {describe, expect, it, vi} from 'vitest';
import {page} from 'vitest/browser';
import {
  MATRIX_TASKS,
  SCENARIO_ACTIVE_PLAN,
  SCENARIO_TODAY,
  matrixCard,
} from '@/app/design/scenarios/priorities/fixtures';
import {PriorityQuadrant} from '@/utils/enums';
import {QUADRANT_ORDER, toPrioritiesPageProps} from '@/utils/oneOffUtils';
import {renderPage} from '../../../../test/component/renderPage';
import {PrioritiesPage} from './PrioritiesPage';

vi.mock('@/actions/matrixActions', () => ({
  updateTaskQuadrantAction: vi.fn(),
  trackTaskAction: vi.fn(),
  completeTaskAction: vi.fn(),
  undoCompleteTaskAction: vi.fn(),
}));
vi.mock('@/actions/taskActions', () => ({createAdhocTaskAction: vi.fn()}));
vi.mock('@/actions/templateActions', () => ({
  createTaskTemplateAction: vi.fn(),
  updateTaskTemplateAction: vi.fn(),
}));

/** More cards than a quadrant can show, so its last one sits at its bottom. */
const CARDS_PER_QUADRANT = 12;
const cardId = (quadrant: PriorityQuadrant, index: number) =>
  `${quadrant}-${index}`;
const [UNTRACKED_TASK] = MATRIX_TASKS.filter(task => task.planId === null);
const FULL_MATRIX = QUADRANT_ORDER.flatMap(quadrant =>
  Array.from({length: CARDS_PER_QUADRANT}, (_, index) => ({
    ...UNTRACKED_TASK,
    id: cardId(quadrant, index),
    title: `One-off ${index + 1}`,
    quadrant,
  })),
);

/** The full matrix, in a frame as tall as the window: the page fills its
    parent's height, as AppShell's <main> does. */
const renderFullMatrix = () =>
  renderPage(
    <div className="h-dvh">
      <PrioritiesPage
        {...toPrioritiesPageProps(
          {tasks: FULL_MATRIX, activePlan: SCENARIO_ACTIVE_PLAN},
          SCENARIO_TODAY,
        )}
      />
    </div>,
  );

/** Opens a card's popover as a mouse does, and returns the card's box. */
const openPopover = async (taskId: string) => {
  const card = document.querySelector(matrixCard(taskId))!;
  card.scrollIntoView({block: 'nearest'});
  await page.elementLocator(card).hover();
  await page
    .elementLocator(card)
    .getByRole('button', {name: 'Move task'})
    .click();
  return card.getBoundingClientRect();
};

/** The popover's first and last lines; its padding is what parts them from
    its edges. */
const popoverTitle = page.getByText('Move to', {exact: true});
const doneRow = page.getByRole('button', {name: 'Done', exact: true});

/** How far the popover's nearest line may be from its card. */
const BESIDE_PX = 24;

describe('Move-to popover', () => {
  it.each(QUADRANT_ORDER)(
    "is fully on screen, beside its card, for %s's last card",
    async quadrant => {
      await renderFullMatrix();
      const card = await openPopover(cardId(quadrant, CARDS_PER_QUADRANT - 1));
      await expect.element(popoverTitle).toBeInViewport({ratio: 1});
      await expect.element(doneRow).toBeInViewport({ratio: 1});

      const gapBelow =
        popoverTitle.element().getBoundingClientRect().top - card.bottom;
      const gapAbove =
        card.top - doneRow.element().getBoundingClientRect().bottom;
      const gap = Math.max(gapBelow, gapAbove);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(BESIDE_PX);
    },
  );

  it('opens below a card that has room under it', async () => {
    await renderFullMatrix();
    const {bottom} = await openPopover(cardId(PriorityQuadrant.DO_FIRST, 0));
    expect(popoverTitle.element().getBoundingClientRect().top).toBeGreaterThan(
      bottom,
    );
  });
});
