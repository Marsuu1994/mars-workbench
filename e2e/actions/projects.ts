/**
 * The Projects page's controls (design/specs/projects.md). Each write waits
 * for its save, so the next step can reload or leave the page.
 */
import type {Locator, Page} from '@playwright/test';
import {dragWithFinger, dragWithMouse} from '../../test/drag';
import {expect, waitForServerAction} from '../fixtures';

export const PROJECTS_PATH = '/kanban/projects';

/** A project's card in the list, which a phone shows only without a detail. */
export const findProjectCard = (page: Page, title: string) =>
  page.locator('button.fx-card').filter({hasText: title});

/** The title of the project the detail shows. */
export const findDetailTitle = (page: Page) =>
  page.getByRole('heading', {level: 2});

/** The rows of the path, top to bottom: a number, a title, what it stands at. */
export const findStepRows = (page: Page) =>
  page.locator('.grid').filter({has: page.locator(':scope > .fx-num')});

export const findStepRow = (page: Page, title: string) =>
  findStepRows(page).filter({hasText: title});

/** Asserts the path: each step's number and title, in order. */
export const expectPath = (page: Page, titles: string[]) =>
  expect(findStepRows(page)).toHaveText(
    titles.map((title, index) => new RegExp(`^${index + 1}${title}`)),
  );

/** Clicks a button that saves, and waits for the server's answer. */
export const clickAndSave = async (page: Page, control: Locator) => {
  const saved = waitForServerAction(page, PROJECTS_PATH);
  await control.click();
  await saved;
};

/** Fills the open modal's title, saves with `submitLabel`, and waits until it
    closes onto the new data. */
export const saveModal = async (
  page: Page,
  title: string,
  submitLabel: string,
) => {
  const modal = page.getByRole('dialog');
  await modal.getByRole('textbox').first().fill(title);
  await clickAndSave(page, modal.getByRole('button', {name: submitLabel}));
  await expect(modal).toBeHidden();
};

/** How long a finger rests on a row before it drags it, with room to spare. */
const HOLD_MS = 400;

/** Drags a step's row onto another one: with a held finger on a phone, with
    the mouse on desktop. */
export const dragStep = async (
  page: Page,
  isMobile: boolean,
  title: string,
  ontoTitle: string,
) => {
  const row = findStepRow(page, title);
  const ontoRow = findStepRow(page, ontoTitle);
  const moved = waitForServerAction(page, PROJECTS_PATH);
  if (isMobile) await dragWithFinger(page, row, ontoRow, HOLD_MS);
  else await dragWithMouse(page, row, ontoRow);
  await moved;
};
