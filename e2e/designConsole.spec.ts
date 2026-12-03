// Spec: design/specs/design-console.md
/**
 * Every Design Console scenario tab renders without a console error and its
 * play steps run: the check an agent would otherwise script in a browser.
 * Then design/specs/design-console.md's journeys, one test each, signed out.
 */
import type {Locator, Page} from '@playwright/test';
import {expect, openPage, test} from './fixtures';

/** Play errors; Next's route announcer is an alert too, but stays empty. */
const findPlayErrors = (page: Page) =>
  page.getByRole('alert').filter({hasText: /\S/});

const FEATURES = ['auth', 'board', 'dump', 'plan', 'priorities', 'projects'];

for (const feature of FEATURES) {
  test(`${feature} scenarios render and play`, async ({page}) => {
    await page.goto(`/design/scenarios/${feature}`);
    const tabs = page
      .getByRole('tablist', {name: 'Scenarios'})
      .getByRole('tab');
    const tabCount = await tabs.count();
    expect(tabCount).toBeGreaterThan(0);

    for (let index = 0; index < tabCount; index++) {
      const tab = tabs.nth(index);
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      // A failed play step prints itself under the frame's title
      await expect(findPlayErrors(page)).toHaveCount(0);
    }
  });
}

test('the gallery renders every layer tab', async ({page}) => {
  await page.goto('/design');
  const tabs = page.getByRole('tab');
  const tabCount = await tabs.count();
  for (let index = 0; index < tabCount; index++) {
    await tabs.nth(index).click();
    await expect(findPlayErrors(page)).toHaveCount(0);
  }
});

// ─── Journeys (design/specs/design-console.md) ──────────────────────────────

const PHONE = {
  viewport: {width: 390, height: 844},
  isMobile: true,
  hasTouch: true,
};

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not on the page');
  return box;
};

const findEntryCards = (page: Page) => ({
  scenarios: page.getByRole('link', {name: /^Scenarios/}),
  demos: page.getByRole('link', {name: /^Demos/}),
});

/** A file the page loads, fetched with the page's own (signed-out) cookies:
    a redirect to sign in would come back as a 3xx. */
const expectServedSignedOut = async (
  page: Page,
  path: string | null,
  contentType: string,
) => {
  expect(path).not.toBeNull();
  const response = await page.request.get(path!, {maxRedirects: 0});
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe(contentType);
};

/**
 * J1 and J2: the same steps at both widths, with the one demo the list
 * holds today. Only where the cards sit and which cut plays differ.
 */
const walkFromGalleryToDemo = async (page: Page, isPhone: boolean) => {
  const cut = isPhone ? 'mobile' : 'desktop';

  await test.step('the gallery: the two cards under the header, no Scenarios button', async () => {
    await openPage(page, '/design');
    const {scenarios, demos} = findEntryCards(page);
    const scenariosBox = await boxOf(scenarios);
    const demosBox = await boxOf(demos);
    if (isPhone) {
      expect(demosBox.y).toBeGreaterThanOrEqual(
        scenariosBox.y + scenariosBox.height,
      );
    } else {
      expect(demosBox.y).toBe(scenariosBox.y);
      expect(demosBox.x).toBeGreaterThan(scenariosBox.x + scenariosBox.width);
    }
    const header = page.locator('header');
    expect(scenariosBox.y).toBeGreaterThan((await boxOf(header)).y);
    await expect(header.getByRole('link')).toHaveCount(0);
    await expect(header.getByRole('button')).toHaveCount(0);
  });

  await test.step('A2 ST-1 R1 open the demos: the demo with its length and no tabs, its cut loading signed out', async () => {
    await findEntryCards(page).demos.click();
    await expect(page).toHaveURL(/\/design\/demo$/);
    await expect(
      page.getByRole('heading', {level: 1, name: 'Demos'}),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', {level: 2, name: 'Plan a week with Claude'}),
    ).toBeVisible();
    await expect(page.getByText('0:34', {exact: true})).toBeVisible();
    await expect(page.getByRole('tablist')).toHaveCount(0);

    const video = page.locator('video');
    await expect(video).toHaveAttribute(
      'src',
      `/demos/plan-with-claude/${cut}.mp4`,
    );
    await expectServedSignedOut(
      page,
      await video.getAttribute('src'),
      'video/mp4',
    );
    const poster = page.locator('img:has(~ video)');
    await expect(poster).toHaveAttribute(
      'src',
      `/demos/plan-with-claude/${cut}-poster.webp`,
    );
    await expectServedSignedOut(
      page,
      await poster.getAttribute('src'),
      'image/webp',
    );
  });

  await test.step('A3 back to the gallery', async () => {
    await page.getByRole('link', {name: 'Design Console'}).click();
    await expect(page).toHaveURL(/\/design$/);
    await expect(findEntryCards(page).scenarios).toBeVisible();
  });

  await test.step('A1 open the scenarios', async () => {
    await findEntryCards(page).scenarios.click();
    await expect(page).toHaveURL(/\/design\/scenarios$/);
    await expect(
      page.getByRole('heading', {level: 1, name: 'Scenarios'}),
    ).toBeVisible();
  });
};

test.describe('journeys', () => {
  // Signed out: no session, so no user is created either
  test.use({storageState: {cookies: [], origins: []}});

  test('J1 from the gallery to a demo - desktop', async ({page}) => {
    await walkFromGalleryToDemo(page, false);
  });

  test.describe('on a phone', () => {
    test.use(PHONE);

    test('J2 from the gallery to a demo - mobile', async ({page}) => {
      await walkFromGalleryToDemo(page, true);
    });
  });
});
