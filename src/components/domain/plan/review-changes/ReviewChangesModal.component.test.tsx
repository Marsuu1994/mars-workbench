/**
 * design/specs/plan.md › Update Plan Flow: the review keeps its header and
 * footer on screen however long its summary is.
 */
import {afterEach, describe, expect, it} from 'vitest';
import {page} from 'vitest/browser';
import {REVIEW_ADDED} from '@/app/design/scenarios/plan/fixtures';
import {renderPage} from '../../../../../test/component/renderPage';
import {ReviewChangesModal} from './ReviewChangesModal';

const DESKTOP = {width: 1280, height: 800};
const SHORT_DESKTOP = {width: 1280, height: 560};
const PHONE = {width: 390, height: 844};
const SHORT_PHONE = {width: 375, height: 553};

/** Far more changes than any of the windows can show. */
const LONG_CHANGE_LIST = Array.from({length: 30}, (_, index) => ({
  ...REVIEW_ADDED[0],
  templateId: `tpl-${index}`,
  title: `Habit ${index + 1}`,
}));

afterEach(() => page.viewport(DESKTOP.width, DESKTOP.height));

describe('Update Plan Flow', () => {
  it.each([
    ['a desktop', DESKTOP],
    ['a short desktop window', SHORT_DESKTOP],
    ['a phone', PHONE],
    ['a short phone', SHORT_PHONE],
  ])(
    'a review longer than the screen keeps its header and footer in view on %s',
    async (_, {width, height}) => {
      await page.viewport(width, height);
      await renderPage(
        <ReviewChangesModal
          isOpen
          onClose={() => {}}
          onConfirm={() => {}}
          added={LONG_CHANGE_LIST}
          removed={[]}
          modified={[]}
          incompleteCounts={{}}
          isSubmitting={false}
        />,
      );

      const title = page.getByText('Review Plan Changes');
      const confirm = page.getByRole('button', {name: 'Confirm & Regenerate'});
      await expect.element(title).toBeInViewport({ratio: 1});
      await expect.element(confirm).toBeInViewport({ratio: 1});
    },
  );
});
