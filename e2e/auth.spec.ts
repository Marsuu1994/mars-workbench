// Spec: design/specs/auth.md
/**
 * Signing in, connecting Claude and Settings: the journeys, each step named by
 * the action it takes, then what only the real server and a real page load
 * show. What each screen shows is held by the component tests next to the auth
 * components.
 */
import type {Page} from '@playwright/test';
import {DEFAULT_THEME, THEME_COOKIE} from '@/utils/theme';
import {
  callMcp,
  findSettings,
  openSettings,
  registerClaude,
  signInThroughGoogleAs,
} from './actions/auth';
import {
  expect,
  openPage,
  reloadPage,
  signInAsNewUser,
  test,
  waitForServerAction,
} from './fixtures';

const SIGNED_OUT = {cookies: [], origins: []};
const SIGN_IN_PAGE = /\/auth\/login/;
const PICKED_THEME = 'p5-dark';
const YEAR_SECONDS = 60 * 60 * 24 * 365;
const MINUTE_SECONDS = 60;

const findGoogleButton = (page: Page) =>
  page.getByRole('button', {name: 'Sign in with Google'});
const findAllow = (page: Page) =>
  page.getByRole('button', {name: 'Allow', exact: true});
const findInvalidTitle = (page: Page) =>
  page.getByRole('heading', {name: "This authorization link isn't valid"});

const findThemeCard = (page: Page, name: string) =>
  findSettings(page).getByRole('button', {name});
/** A theme's check: the one icon a card can hold. */
const findCheck = (page: Page, name: string) =>
  findThemeCard(page, name).locator('svg');

const expectTheme = (page: Page, theme: string) =>
  expect(page.locator('html')).toHaveAttribute('data-theme', theme);

/** The theme a page arrives in, read off the server's HTML before any script. */
const readServedTheme = async (page: Page) => {
  const html = await (await page.request.get('/kanban')).text();
  return html.match(/<html[^>]*data-theme="([^"]+)"/)?.[1];
};

interface Journey {
  page: Page;
  user: {id: string; email: string};
  isMobile: boolean;
}

// ─── Signing in ─────────────────────────────────────────────────────────────

test.describe('signed out', () => {
  test.use({storageState: SIGNED_OUT});

  const signInToProjects = async ({page, user}: Journey) => {
    await signInThroughGoogleAs(page, user.id);

    await test.step('auth:ST-1 auth:R1 open the Projects page: the sign-in page shows', async () => {
      await openPage(page, '/kanban/projects');
      await expect(page).toHaveURL(SIGN_IN_PAGE);
      await expect(findGoogleButton(page)).toBeVisible();
    });

    await test.step('auth:A1 auth:R2 auth:R2-1 sign in: the Projects page opens', async () => {
      await findGoogleButton(page).click();
      await page.waitForURL(/\/kanban\/projects$/);
      await expect(
        page.getByRole('heading', {name: 'Projects'}).first(),
      ).toBeVisible();
    });
  };

  test('auth:J1 auth:J1-1 auth:J1-2 sign in on desktop, back to the page asked for', async ({
    page,
    user,
    isMobile,
  }) => {
    test.skip(isMobile, 'J1 is the desktop journey; J2 is the mobile one');
    await signInToProjects({page, user, isMobile});
  });

  test('auth:J2 sign in on mobile, back to the page asked for', async ({
    page,
    user,
    isMobile,
  }) => {
    test.skip(!isMobile, 'J2 is the mobile journey; J1 is the desktop one');
    await signInToProjects({page, user, isMobile});
  });

  test("auth:R4 a new user's first sign-in lands on the board that asks for a first plan", async ({
    page,
    user,
  }) => {
    await signInThroughGoogleAs(page, user.id);
    await openPage(page, '/');
    await findGoogleButton(page).click();
    await page.waitForURL(/\/kanban$/);
    await expect(
      page.getByRole('link', {name: 'Create your first plan'}),
    ).toBeVisible();
  });

  test('auth:ST-2 a failed sign-in comes back to the sign-in page and says so', async ({
    page,
  }) => {
    await page.goto('/auth/callback?error=server_error');
    await expect(page).toHaveURL(/\/auth\/login\?signInFailed=1$/);
    await expect(
      page.getByText('Sign-in failed. Please try again.'),
    ).toBeVisible();
    await expect(findGoogleButton(page)).toBeVisible();
  });
});

// ─── Connecting a client ────────────────────────────────────────────────────

const connectClaude = async ({page, user}: Journey) => {
  const claude = await registerClaude(page);

  await test.step('auth:ST-4 Claude opens its request: the consent screen names Claude, the account and where it goes back to', async () => {
    await openPage(page, claude.authorizeUrl);
    await expect(
      page.getByRole('heading', {name: /^Claude wants to access/}),
    ).toBeVisible();
    await expect(page.getByText(user.email)).toBeVisible();
    await expect(page.getByText(claude.host, {exact: true})).toBeVisible();
  });

  await test.step('auth:A2 auth:R5 auth:R6 allow it: the browser is back at Claude, whose token the MCP endpoint takes', async () => {
    await findAllow(page).click();
    const code = (await claude.readAnswer()).get('code');
    expect(code).toBeTruthy();
    const token = await claude.getToken(code!);
    expect(await callMcp(page, token)).toBe(200);
  });

  await test.step('auth:ST-5 Claude asks again: the browser goes straight back, with no screen', async () => {
    const openedHosts: string[] = [];
    page.on('framenavigated', frame =>
      openedHosts.push(new URL(frame.url()).host),
    );
    await page.goto(claude.authorizeUrl);
    expect((await claude.readAnswer()).get('code')).toBeTruthy();
    expect(openedHosts).toEqual([claude.host]);
  });
};

test('auth:J3 auth:J3-1 auth:J3-2 auth:J3-3 connect Claude on desktop', async ({
  page,
  user,
  isMobile,
}) => {
  test.skip(isMobile, 'J3 is the desktop journey; J4 is the mobile one');
  await connectClaude({page, user, isMobile});
});

test('auth:J4 connect Claude on mobile', async ({page, user, isMobile}) => {
  test.skip(!isMobile, 'J4 is the mobile journey; J3 is the desktop one');
  await connectClaude({page, user, isMobile});
});

test('auth:ST-4 a client the user allowed asks for more scopes: the consent screen shows again', async ({
  page,
}) => {
  const claude = await registerClaude(page);
  await openPage(page, claude.buildAuthorizeUrl('openid'));
  await findAllow(page).click();
  await claude.readAnswer();

  await page.goto(claude.buildAuthorizeUrl('openid email'));
  await expect(findAllow(page)).toBeVisible();
});

test('auth:ST-6 auth:R8 a request that is missing, unknown or already decided shows the invalid screen', async ({
  page,
  context,
}) => {
  await page.goto('/oauth/consent');
  await expect(findInvalidTitle(page)).toBeVisible();
  await page.goto('/oauth/consent?authorization_id=unknown');
  await expect(findInvalidTitle(page)).toBeVisible();

  // The same request open twice, decided in the first
  const claude = await registerClaude(page);
  await openPage(page, claude.authorizeUrl);
  const secondPage = await context.newPage();
  await openPage(secondPage, page.url());
  await expect(findAllow(secondPage)).toBeVisible();
  const requestUrl = page.url();
  await page.getByRole('button', {name: 'Deny'}).click();
  await claude.readAnswer();

  await findAllow(secondPage).click();
  await expect(findInvalidTitle(secondPage)).toBeVisible();
  await page.goto(requestUrl);
  await expect(findInvalidTitle(page)).toBeVisible();
});

test('auth:R7 a request opened by one account is invalid for another', async ({
  page,
  browser,
}) => {
  const claude = await registerClaude(page);
  await openPage(page, claude.authorizeUrl);
  await expect(findAllow(page)).toBeVisible();

  const otherContext = await browser.newContext({
    storageState: await signInAsNewUser(),
  });
  const otherPage = await otherContext.newPage();
  await otherPage.goto(page.url());
  await expect(findInvalidTitle(otherPage)).toBeVisible();
  await otherContext.close();
});

test("auth:R9 the consent page tells browsers never to show it inside another site's page", async ({
  page,
}) => {
  const response = await page.goto('/oauth/consent');
  const headers = response!.headers();
  expect(headers['content-security-policy']).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers['x-frame-options']).toBe('DENY');
});

// ─── Settings ───────────────────────────────────────────────────────────────

const changeTheme = async ({page, user, isMobile}: Journey) => {
  // The system asks for the theme's opposite, which the app doesn't follow
  await page.emulateMedia({colorScheme: 'light'});

  await test.step('auth:TH-3 open the board: it shows in Sora dark', async () => {
    await openPage(page, '/kanban');
    await expectTheme(page, DEFAULT_THEME);
  });

  await test.step("auth:A5 open Settings: Sora dark's card has the check", async () => {
    await openSettings(page, isMobile, user.email);
    await expect(findCheck(page, 'Sora dark')).toBeVisible();
  });

  await test.step('auth:A7 auth:TH-1 pick P5 dark: the page changes, and the check moves', async () => {
    const saved = waitForServerAction(page, '/kanban');
    await findThemeCard(page, 'P5 dark').click();
    await expectTheme(page, PICKED_THEME);
    await expect(findCheck(page, 'P5 dark')).toBeVisible();
    await expect(findCheck(page, 'Sora dark')).toHaveCount(0);
    await saved;
  });

  await test.step('auth:A6 auth:TH-2 close Settings and reload: the board arrives in P5 dark, saved for a year', async () => {
    await page.getByRole('button', {name: 'Close settings'}).click();
    await expect(findSettings(page)).toBeHidden();
    expect(await readServedTheme(page)).toBe(PICKED_THEME);
    await reloadPage(page);
    await expectTheme(page, PICKED_THEME);

    const cookies = await page.context().cookies();
    const {expires} = cookies.find(({name}) => name === THEME_COOKIE)!;
    const secondsLeft = expires - Date.now() / 1000;
    expect(Math.abs(secondsLeft - YEAR_SECONDS)).toBeLessThan(MINUTE_SECONDS);
  });
};

test('auth:J5 auth:J5-1 auth:J5-2 auth:J5-3 auth:J5-4 change the theme on desktop', async ({
  page,
  user,
  isMobile,
}) => {
  test.skip(isMobile, 'J5 is the desktop journey; J6 is the mobile one');
  await changeTheme({page, user, isMobile});
});

test('auth:J6 change the theme on mobile', async ({page, user, isMobile}) => {
  test.skip(!isMobile, 'J6 is the mobile journey; J5 is the desktop one');
  await changeTheme({page, user, isMobile});
});

test('auth:TH-4 a theme that was never saved is gone once the page is loaded again', async ({
  page,
  user,
  isMobile,
}) => {
  await openSettings(page, isMobile, user.email);
  // The save never reaches the server
  await page.route('**/kanban', route =>
    route.request().method() === 'POST' ? undefined : route.continue(),
  );
  await findThemeCard(page, 'P5 dark').click();
  await expectTheme(page, PICKED_THEME);

  await page.reload();
  await expectTheme(page, DEFAULT_THEME);
});

const signOut = async ({page, user, isMobile}: Journey) => {
  const signOutButton = findSettings(page).getByRole('button', {
    name: 'Sign out',
  });

  await test.step('auth:A5 auth:SET-4 open Settings and press Sign out: the question shows', async () => {
    await openSettings(page, isMobile, user.email);
    await signOutButton.click();
    await expect(page.getByText('Sign out?')).toBeVisible();
  });

  await test.step('auth:A8 sign out: the sign-in page shows', async () => {
    await signOutButton.click();
    await page.waitForURL(/\/auth\/login$/);
    await expect(findGoogleButton(page)).toBeVisible();
  });

  await test.step('auth:R1 open the board: the sign-in page shows again', async () => {
    await page.goto('/kanban');
    await expect(page).toHaveURL(SIGN_IN_PAGE);
  });
};

test('auth:J7 auth:J7-1 auth:J7-2 auth:J7-3 sign out on desktop', async ({
  page,
  user,
  isMobile,
}) => {
  test.skip(isMobile, 'J7 is the desktop journey; J8 is the mobile one');
  await signOut({page, user, isMobile});
});

test('auth:J8 sign out on mobile', async ({page, user, isMobile}) => {
  test.skip(!isMobile, 'J8 is the mobile journey; J7 is the desktop one');
  await signOut({page, user, isMobile});
});
