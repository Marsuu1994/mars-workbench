// Spec: design/specs/auth.md
import {beforeEach, describe, expect, it, onTestFinished, vi} from 'vitest';
import {page} from 'vitest/browser';
import {renderPage} from '../../../../test/component/renderPage';
import LoginPage from './page';

const {getUser, signInWithOAuth, replace} = vi.hoisted(() => ({
  getUser: vi.fn(),
  signInWithOAuth: vi.fn(),
  replace: vi.fn(),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({auth: {getUser, signInWithOAuth}}),
}));
vi.mock('next/navigation', () => {
  const router = {replace};
  return {useRouter: () => router};
});

const findGoogleButton = () =>
  page.getByRole('button', {name: 'Sign in with Google'});

const renderLogin = (searchParams: Record<string, string> = {}) =>
  renderPage(<LoginPage searchParams={Promise.resolve(searchParams)} />);

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({data: {user: null}});
});

describe('Sign-in page', () => {
  it("auth:ST-1 auth:A1 a signed-out visitor sees no error, and the button opens Google's sign-in", async () => {
    await renderLogin();

    await expect.element(findGoogleButton()).toBeVisible();
    await expect
      .element(page.getByText('Sign-in failed. Please try again.'))
      .not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();

    await findGoogleButton().click();
    expect(signInWithOAuth).toHaveBeenCalledExactlyOnceWith({
      provider: 'google',
      options: {redirectTo: `${window.location.origin}/auth/callback`},
    });
  });

  it('auth:ST-2 a visitor back from a failed sign-in sees why, above the button', async () => {
    await renderLogin({signInFailed: '1'});

    const error = page.getByText('Sign-in failed. Please try again.');
    await expect.element(error).toBeVisible();
    expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
      findGoogleButton().element().getBoundingClientRect().top,
    );
  });

  it('auth:R2-1 auth:R2-3 a new sign-in remembers the page asked for, and a plain one forgets an earlier page', async () => {
    const setCookie = vi.spyOn(document, 'cookie', 'set');
    onTestFinished(() => setCookie.mockRestore());

    const {unmount} = await renderLogin({next: '/kanban/dump'});
    await findGoogleButton().click();
    await unmount();
    await renderLogin();
    await findGoogleButton().click();

    expect(setCookie.mock.calls.flat()).toEqual([
      expect.stringMatching(/^mw-auth-next=%2Fkanban%2Fdump; .*Max-Age=600/),
      expect.stringMatching(/^mw-auth-next=%2F; .*Max-Age=0/),
    ]);
  });

  for (const {place, searchParams, path} of [
    {
      place: 'the page they asked for',
      searchParams: {next: '/kanban/dump?x=1'},
      path: '/kanban/dump?x=1',
    },
    {place: 'the board, when they asked for none', searchParams: {}, path: '/'},
    {
      place: 'the board, for a page outside the app',
      searchParams: {next: '//evil.example'},
      path: '/',
    },
  ]) {
    it(`auth:ST-3 a signed-in user goes straight to ${place}`, async () => {
      getUser.mockResolvedValue({data: {user: {id: 'user'}}});
      await renderLogin(searchParams);

      await expect.poll(() => replace.mock.calls).toEqual([[path]]);
      await expect.element(findGoogleButton()).not.toBeInTheDocument();
    });
  }
});
