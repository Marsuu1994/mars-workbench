// Spec: design/specs/dump.md
/**
 * The dump's journeys, each step named by the action it takes, and the app
 * installed from the page. What the page shows in each state is held by the
 * component tests next to its components.
 */
import type {Page} from '@playwright/test';
import {
  expect,
  expectToSee,
  openPage,
  reloadPage,
  test,
  waitForServerAction,
} from './fixtures';

const DUMP_PATH = '/kanban/dump';
const FIRST_THOUGHT = ['Call the dentist', 'before the calendar fills up'];
const SECOND_THOUGHT = 'The board needs a weekly review';
const LONG_ENTRY_LINES = 10;

const findField = (page: Page) =>
  page.getByRole('textbox', {name: "What's on your mind?"});
const findDumpButton = (page: Page) =>
  page.getByRole('button', {name: 'Dump', exact: true});

/**
 * One text shows above another. It retries: an entry's card is drawn anew
 * once its save lands, and for that moment it has no place on the page.
 */
const expectAbove = (page: Page, upper: string, lower: string) =>
  expect(async () => {
    const upperBox = await page.getByText(upper).boundingBox();
    const lowerBox = await page.getByText(lower).boundingBox();
    expect(upperBox?.y).toBeLessThan(lowerBox?.y ?? 0);
  }).toPass({timeout: 5_000});

/** The second thought sits above the first, and both are counted. */
const expectBothThoughts = async (page: Page) => {
  await expectToSee(page, '2 entries');
  await expectAbove(page, SECOND_THOUGHT, FIRST_THOUGHT[0]);
};

test('dump:J1 dump:J2 clear your head', async ({page, isMobile}) => {
  await openPage(page, '/kanban');

  await test.step('dump:J1-1 dump:J2-1 dump:A1 dump:R7 open the dump, with no plan for the week', async () => {
    await page
      .getByRole('link', {name: 'Dump'})
      .filter({visible: true})
      .click();
    await page.waitForURL(`**${DUMP_PATH}`);
    await expectToSee(page, 'Nothing here yet');
    await expectToSee(page, '0 entries');
    await page.waitForLoadState('networkidle');
  });

  await test.step('dump:J1-2 dump:J2-2 dump:A2 dump a thought of two lines', async () => {
    const field = findField(page);
    await field.click();
    await page.keyboard.type(FIRST_THOUGHT[0]);
    await page.keyboard.press('Enter');
    await page.keyboard.type(FIRST_THOUGHT[1]);
    const saved = waitForServerAction(page, DUMP_PATH);
    if (isMobile) {
      await findDumpButton(page).click();
    } else {
      await page.keyboard.press('Control+Enter');
    }
    await expect(page.getByText(FIRST_THOUGHT[0])).toHaveText(
      FIRST_THOUGHT.join('\n'),
      {useInnerText: true},
    );
    await expectToSee(page, 'Today');
    await expectToSee(page, '1 entry');
    await expect(field).toHaveValue('');
    await saved;
  });

  await test.step('dump:J1-3 dump:A2 dump a second thought with the button', async () => {
    await findField(page).fill(SECOND_THOUGHT);
    const saved = waitForServerAction(page, DUMP_PATH);
    await findDumpButton(page).click();
    await expectBothThoughts(page);
    await saved;
  });

  await test.step('dump:J1-4 both thoughts are there after a reload', async () => {
    await reloadPage(page);
    await expectBothThoughts(page);
  });
});

test('dump:J3 dump:J4 read back', async ({page, seed}) => {
  await seed.createDumpEntry('The oldest thought');
  for (let index = 1; index <= 19; index++) {
    await seed.createDumpEntry(`Thought ${index}`);
  }
  await seed.createDumpEntry(
    Array.from(
      {length: LONG_ENTRY_LINES},
      (_, index) => `Line ${index + 1}`,
    ).join('\n'),
  );
  const longEntry = page.getByText('Line 1');
  const readHeight = async () => (await longEntry.boundingBox())!.height;

  await test.step('dump:J3-1 the newest entries, the long one on top', async () => {
    await openPage(page, DUMP_PATH);
    await expectToSee(page, '21 entries');
    await expect(page.getByRole('button', {name: 'Show more'})).toBeVisible();
    await expectAbove(page, 'Line 1', 'Thought 19');
    await expect(page.getByText('The oldest thought')).toHaveCount(0);
  });

  await test.step('dump:J3-2 dump:A3 show the whole long entry', async () => {
    const shortHeight = await readHeight();
    await page.getByRole('button', {name: 'Show more'}).click();
    await expect(page.getByRole('button', {name: 'Show less'})).toBeVisible();
    // Six lines became ten
    expect((await readHeight()) / shortHeight).toBeCloseTo(
      LONG_ENTRY_LINES / 6,
      1,
    );
  });

  await test.step('dump:J3-3 dump:A4 scroll to the oldest entry', async () => {
    await page.getByText('Thought 1', {exact: true}).scrollIntoViewIfNeeded();
    await expectToSee(page, 'The oldest thought');
  });
});

test('dump:A5 an app installed from the dump opens on the dump, one from the board on the board', async ({
  page,
  playwright,
  baseURL,
}) => {
  // A browser fetches a manifest without the session cookie
  const signedOut = await playwright.request.newContext({
    baseURL,
    storageState: {cookies: [], origins: []},
  });
  const readManifest = async () => {
    const href = await page
      .locator('link[rel="manifest"]')
      .getAttribute('href');
    const response = await signedOut.get(href!);
    return response.json();
  };

  await page.goto(DUMP_PATH);
  expect(await readManifest()).toMatchObject({
    short_name: 'Dump',
    start_url: DUMP_PATH,
  });
  await expect(
    page.locator('meta[name="apple-mobile-web-app-title"]'),
  ).toHaveAttribute('content', 'Dump');

  await page.goto('/kanban');
  expect(await readManifest()).toMatchObject({start_url: '/kanban'});

  await signedOut.dispose();
});
