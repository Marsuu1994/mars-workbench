// Spec: design/specs/auth.md
import {afterEach, describe, expect, it, vi} from 'vitest';
import {page} from 'vitest/browser';
import {SCENARIO_USER} from '@/app/design/scenarios/auth/fixtures';
import {useSettingsStore} from '@/store/settingsStore';
import {DEFAULT_THEME} from '@/utils/theme';
import {renderPage} from '../../../test/component/renderPage';
import {AppShell} from './AppShell';

const {getPathname} = vi.hoisted(() => ({getPathname: vi.fn()}));
vi.mock('@/actions/settingsActions', () => ({updateThemeAction: vi.fn()}));
vi.mock('next/navigation', () => ({
  usePathname: getPathname,
  useRouter: () => ({push: vi.fn()}),
}));

const DESKTOP_VIEWPORT = {width: 1280, height: 800};
const MOBILE_VIEWPORT = {width: 390, height: 844};

const renderShellAt = async (
  pathname: string,
  user: typeof SCENARIO_USER | null = SCENARIO_USER,
) => {
  getPathname.mockReturnValue(pathname);
  await renderPage(
    <AppShell user={user} activePlanId={null} theme={DEFAULT_THEME}>
      <p>The page</p>
    </AppShell>,
  );
};

/** What the sidebar and the tab bar both hold: the links to the app's pages. */
const findNavLinks = () => page.getByRole('link').elements();
/** Where the open Settings sits, or null while it's closed. */
const readSettingsBox = () => {
  const box = document
    .querySelector('dialog[open] .modal-box')
    ?.getBoundingClientRect();
  return box
    ? {
        left: Math.round(box.left),
        right: Math.round(box.right),
        top: Math.round(box.top),
        bottom: Math.round(box.bottom),
      }
    : null;
};

afterEach(async () => {
  useSettingsStore.getState().close();
  await page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height);
});

describe('App shell', () => {
  for (const {name, viewport} of [
    {name: 'desktop', viewport: DESKTOP_VIEWPORT},
    {name: 'mobile', viewport: MOBILE_VIEWPORT},
  ]) {
    it(`auth:SIGN-2 auth:CONS-8 the sign-in page and the consent page show no sidebar and no tab bar on ${name}`, async () => {
      await page.viewport(viewport.width, viewport.height);
      await renderShellAt('/auth/login', null);
      await expect.element(page.getByText('The page')).toBeVisible();
      expect(findNavLinks()).toEqual([]);

      await renderShellAt('/oauth/consent');
      await expect.element(page.getByText('The page').last()).toBeVisible();
      expect(findNavLinks()).toEqual([]);
    });
  }

  it("auth:A5 auth:SET-2 auth:SET-2-1 the user's row in the sidebar opens Settings in the middle of a desktop window", async () => {
    await renderShellAt('/kanban');
    expect(findNavLinks()).not.toEqual([]);
    await page
      .getByRole('button', {name: new RegExp(SCENARIO_USER.email)})
      .click();

    // The same room on its left as on its right, and above it as below it
    await expect
      .poll(() => {
        const box = readSettingsBox();
        return box && [box.left + box.right, box.top + box.bottom];
      })
      .toEqual([DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height]);
    expect(readSettingsBox()!.left).toBeGreaterThan(0);
    expect(readSettingsBox()!.top).toBeGreaterThan(0);
  });

  it('auth:A5 auth:SET-2 auth:SET-2-2 Settings in the tab bar opens it in a sheet at the bottom of a phone', async () => {
    await page.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height);
    await renderShellAt('/kanban');
    expect(findNavLinks()).not.toEqual([]);
    await page.getByRole('button', {name: 'Settings', exact: true}).click();

    await expect.poll(readSettingsBox).toMatchObject({
      left: 0,
      right: MOBILE_VIEWPORT.width,
      bottom: MOBILE_VIEWPORT.height,
    });
    expect(readSettingsBox()!.top).toBeGreaterThan(0);
  });
});
