// Spec: design/specs/auth.md
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import {page, userEvent} from 'vitest/browser';
import {updateThemeAction} from '@/actions/settingsActions';
import {SCENARIO_USER} from '@/app/design/scenarios/auth/fixtures';
import {useSettingsStore} from '@/store/settingsStore';
import {DEFAULT_THEME} from '@/utils/theme';
import {renderPage} from '../../../../test/component/renderPage';
import {SettingsSheet} from './SettingsSheet';

const {signOut, push} = vi.hoisted(() => ({signOut: vi.fn(), push: vi.fn()}));
vi.mock('@/actions/settingsActions', () => ({updateThemeAction: vi.fn()}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({auth: {signOut}}),
}));
vi.mock('next/navigation', () => ({useRouter: () => ({push})}));

const DESKTOP_VIEWPORT = {width: 1280, height: 800};
const MOBILE_VIEWPORT = {width: 390, height: 844};
const THEME_NAMES = ['Sora light', 'Sora dark', 'P5 dark'];
const TAGLINES = ['Dawn on Mars', 'Night ops deck', 'Calling card'];

const findDialog = () => document.querySelector('dialog')!;
const findButton = (name: string) =>
  page.getByRole('button', {name, exact: true});
const findThemeCard = (name: string) =>
  page.getByRole('button', {name: new RegExp(name)});
/** Every card beside Sora light's, itself included, in order. */
const findThemeCards = () => [
  ...findThemeCard(THEME_NAMES[0]).element().parentElement!.children,
];
/** The themes whose card has the check, its one icon. */
const findCheckedThemes = () =>
  findThemeCards().flatMap((card, index) =>
    card.querySelector('svg') ? [THEME_NAMES[index]] : [],
  );
const findQuestion = () => page.getByText('Sign out?');
const pageTheme = () => document.documentElement.getAttribute('data-theme');
const pageColor = () =>
  getComputedStyle(document.documentElement).getPropertyValue(
    '--color-base-300',
  );

const openSettings = async () => {
  useSettingsStore.getState().open();
  await expect.poll(() => findDialog().open).toBe(true);
};

beforeEach(async () => {
  vi.clearAllMocks();
  signOut.mockResolvedValue({error: null});
  vi.mocked(updateThemeAction).mockResolvedValue(undefined);
  await renderPage(
    <>
      <p>The page</p>
      <SettingsSheet user={SCENARIO_USER} initialTheme={DEFAULT_THEME} />
    </>,
  );
  await openSettings();
});

afterEach(() => {
  useSettingsStore.getState().close();
  document.documentElement.setAttribute('data-theme', DEFAULT_THEME);
});

describe('Settings', () => {
  it('auth:SET-1 shows its title, the user, the themes, Sign out and the version, from top to bottom', async () => {
    await expect.element(findButton('Close settings')).toBeVisible();
    const rows = [
      page.getByText('Settings', {exact: true}),
      page.getByText('LJ', {exact: true}),
      findThemeCard(THEME_NAMES[0]),
      findButton('Sign out'),
      page.getByText(/^Mars Workbench v/),
    ].map(locator => locator.element().getBoundingClientRect().top);
    expect(rows).toEqual([...rows].sort((first, second) => first - second));
    await expect.element(page.getByText(SCENARIO_USER.name)).toBeVisible();
    await expect.element(page.getByText(SCENARIO_USER.email)).toBeVisible();
  });

  it("auth:SET-3 shows the three themes side by side, each with its colours, name and tagline, and a check on the current one's card alone", () => {
    const cards = findThemeCards();
    expect(cards).toHaveLength(THEME_NAMES.length);
    const boxes = cards.map(card => card.getBoundingClientRect());
    expect(new Set(boxes.map(({top}) => top)).size).toBe(1);
    expect(boxes[0].right).toBeLessThan(boxes[1].left);
    expect(boxes[1].right).toBeLessThan(boxes[2].left);

    const previewColors = cards.map(
      card => getComputedStyle(card.firstElementChild!).backgroundColor,
    );
    expect(new Set(previewColors).size).toBe(THEME_NAMES.length);
    cards.forEach((card, index) =>
      expect(card.textContent).toBe(`${THEME_NAMES[index]}${TAGLINES[index]}`),
    );
    expect(findCheckedThemes()).toEqual(['Sora dark']);
  });

  for (const {way, close} of [
    {
      way: 'its close button',
      close: () => findButton('Close settings').click(),
    },
    {
      way: 'a press outside it',
      close: () => userEvent.click(findDialog(), {position: {x: 5, y: 5}}),
    },
    {way: 'Esc', close: () => userEvent.keyboard('{Escape}')},
  ]) {
    it(`auth:A6 ${way} closes it`, async () => {
      await close();
      await expect.poll(() => findDialog().open).toBe(false);
      // The page behind it stays where and as it was
      await expect.element(page.getByText('The page')).toBeVisible();
      expect(push).not.toHaveBeenCalled();
      expect(pageTheme()).toBe(DEFAULT_THEME);
    });
  }
});

describe('Settings coming in', () => {
  const findBox = () => findDialog().querySelector('.modal-box')!;
  /**
   * Opens Settings, and reads its box where its motion starts and ends. Each
   * transition is paused as it begins, so a slow run can't miss it.
   */
  const measureOpening = async () => {
    // The close event comes after the dialog has closed, and closes the store too
    const closed = new Promise(resolve => {
      findDialog().addEventListener('close', resolve, {once: true});
    });
    useSettingsStore.getState().close();
    await closed;
    for (const motion of findBox().getAnimations()) motion.finish();

    const findTransitions = () =>
      findBox()
        .getAnimations()
        .filter(motion => motion instanceof CSSTransition);
    const pauseAtStart = () => {
      for (const motion of findTransitions()) {
        motion.pause();
        motion.currentTime = 0;
      }
    };
    findBox().addEventListener('transitionrun', pauseAtStart);
    await openSettings();
    await expect
      .poll(() => findTransitions().map(({playState}) => playState))
      .toContain('paused');
    findBox().removeEventListener('transitionrun', pauseAtStart);
    const start = findBox().getBoundingClientRect();
    for (const motion of findTransitions()) motion.finish();
    return {start, end: findBox().getBoundingClientRect()};
  };

  beforeEach(() => {
    const {innerWidth, innerHeight} = window;
    onTestFinished(() => page.viewport(innerWidth, innerHeight));
  });

  it('auth:FX-4 auth:FX-4-1 on desktop, rises and grows into place each time it opens', async () => {
    await page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height);
    for (let opening = 0; opening < 2; opening++) {
      const {start, end} = await measureOpening();
      const middleOf = ({top, bottom}: DOMRect) => (top + bottom) / 2;
      expect(middleOf(start)).toBeGreaterThan(middleOf(end));
      expect(start.width).toBeLessThan(end.width);
    }
  });

  it('auth:FX-4 auth:FX-4-2 on mobile, slides up from below the bottom edge each time it opens', async () => {
    await page.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height);
    for (let opening = 0; opening < 2; opening++) {
      const {start, end} = await measureOpening();
      expect(start.top).toBeGreaterThanOrEqual(window.innerHeight);
      expect(end.bottom).toBeCloseTo(window.innerHeight, 0);
    }
  });
});

describe('Theme', () => {
  it('auth:A7 auth:TH-1 a picked theme shows on the page and moves the check before the server has saved it', async () => {
    const {promise: saved, resolve: finishSaving} =
      Promise.withResolvers<void>();
    vi.mocked(updateThemeAction).mockReturnValue(saved);
    const colorBefore = pageColor();

    await findThemeCard('P5 dark').click();

    expect(updateThemeAction).toHaveBeenCalledExactlyOnceWith('p5-dark');
    await expect.poll(pageTheme).toBe('p5-dark');
    expect(pageColor()).not.toBe(colorBefore);
    await expect.poll(findCheckedThemes).toEqual(['P5 dark']);
    finishSaving();
  });

  it("auth:A7 pressing the current theme's card does nothing", async () => {
    await findThemeCard('Sora dark').click();
    expect(updateThemeAction).not.toHaveBeenCalled();
    expect(pageTheme()).toBe(DEFAULT_THEME);
  });

  it('auth:TH-4 the page keeps the picked theme when its save fails', async () => {
    const failedSave = Promise.reject(new Error('offline'));
    failedSave.catch(() => {});
    vi.mocked(updateThemeAction).mockReturnValue(failedSave);

    await findThemeCard('Sora light').click();
    await expect(failedSave).rejects.toThrow('offline');
    await new Promise(requestAnimationFrame);

    expect(pageTheme()).toBe('mars-light');
    expect(findCheckedThemes()).toEqual(['Sora light']);
  });
});

describe('Sign out', () => {
  it('auth:SET-4 auth:A9 the first press asks, and Cancel or closing Settings drops the question', async () => {
    await findButton('Sign out').click();
    await expect.element(findQuestion()).toBeVisible();
    expect(signOut).not.toHaveBeenCalled();

    await findButton('Cancel').click();
    await expect.element(findQuestion()).not.toBeInTheDocument();
    await expect.element(findButton('Sign out')).toBeVisible();

    await findButton('Sign out').click();
    await expect.element(findQuestion()).toBeVisible();
    await findButton('Close settings').click();
    await expect.poll(() => findDialog().open).toBe(false);
    await openSettings();
    await expect.element(findButton('Sign out')).toBeVisible();
    await expect.element(findQuestion()).not.toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('auth:A8 auth:SET-5 the second press signs out, its buttons waiting, then closes Settings and opens the sign-in page', async () => {
    const {promise: signedOut, resolve: finishSigningOut} =
      Promise.withResolvers<{error: null}>();
    signOut.mockReturnValue(signedOut);

    await findButton('Sign out').click();
    await findButton('Sign out').click();

    await expect.element(findButton('Sign out')).toBeDisabled();
    await expect.element(findButton('Cancel')).toBeDisabled();
    expect(push).not.toHaveBeenCalled();
    expect(findDialog().open).toBe(true);

    finishSigningOut({error: null});
    await expect.poll(() => push.mock.calls).toEqual([['/auth/login']]);
    await expect.poll(() => findDialog().open).toBe(false);
    expect(signOut).toHaveBeenCalledOnce();
  });
});
