/**
 * design/specs/dump.md, one describe per flow. Every test seeds the entries
 * it reads (e2e/fixtures.ts) and runs at both widths.
 */
import {expect, expectToSee, test} from './fixtures';

const ENTRY = 'Maybe the board needs a weekly review ritual on Sundays.';

test.describe('Dump Landing Flow (View)', () => {
  test('the dump shows its entries and the composer', async ({page, seed}) => {
    await seed.createDumpEntry(ENTRY);

    await page.goto('/kanban/dump');
    await expect(
      page.getByRole('textbox', {name: "What's on your mind?"}),
    ).toBeVisible();
    await expectToSee(page, ENTRY);
  });

  test('an app installed from the dump opens on the dump, one from the board on the board', async ({
    page,
    playwright,
    baseURL,
  }) => {
    // A browser fetches a manifest without the session cookie
    const signedOut = await playwright.request.newContext({
      baseURL,
      storageState: {cookies: [], origins: []},
    });
    const readStartUrl = async () => {
      const href = await page
        .locator('link[rel="manifest"]')
        .getAttribute('href');
      const response = await signedOut.get(href!);
      return (await response.json()).start_url;
    };

    await page.goto('/kanban/dump');
    expect(await readStartUrl()).toBe('/kanban/dump');
    await expect(
      page.locator('meta[name="apple-mobile-web-app-title"]'),
    ).toHaveAttribute('content', 'Dump');

    await page.goto('/kanban');
    expect(await readStartUrl()).toBe('/kanban');

    await signedOut.dispose();
  });
});
