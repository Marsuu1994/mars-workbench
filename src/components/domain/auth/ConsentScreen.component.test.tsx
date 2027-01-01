// Spec: design/specs/auth.md
import {describe, expect, it, vi} from 'vitest';
import {page} from 'vitest/browser';
import {SCENARIO_CONSENT_REQUEST} from '@/app/design/scenarios/auth/fixtures';
import type {OAuthConsentRequest} from '@/types/oauth';
import {ConsentDecision} from '@/utils/oauthConsent';
import {renderPage} from '../../../../test/component/renderPage';
import {ConsentInvalidScreen} from './ConsentInvalidScreen';
import {ConsentScreen} from './ConsentScreen';

/** A picture a browser can draw without a network. */
const LOGO_URL =
  'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';
const CAPABILITIES = [
  "Read your planning contextThis week's plan and progress, last week's stats, and your task templates",
  "Create and update your weekly plansAdd, change, or remove tasks on this week's plan",
];

const renderConsent = (
  request: Partial<OAuthConsentRequest> = {},
  onDecision: (decision: ConsentDecision) => Promise<void> = async () => {},
) =>
  renderPage(
    <ConsentScreen
      request={{...SCENARIO_CONSENT_REQUEST, ...request}}
      onDecision={onDecision}
    />,
  );

const findButton = (name: string) =>
  page.getByRole('button', {name, exact: true});
const boxOf = (element: Element) => element.getBoundingClientRect();
/** Every entry of the list of what the client can do, under its label. */
const findCapabilities = () =>
  [...page.getByText('This will let Claude').element().parentElement!.children]
    .slice(1)
    .map(entry => entry.textContent);

describe('Consent screen', () => {
  it('auth:ST-4 auth:CONS-1 auth:CONS-1-1 auth:CONS-1-2 auth:CONS-1-3 auth:CONS-1-4 auth:CONS-1-5 auth:CONS-4 shows who asks, for whose account, what for and where the user goes back to, over Deny and Allow', async () => {
    await renderConsent();

    const title = page.getByRole('heading', {
      name: 'Claude wants to access your Mars Workbench account',
    });
    const deny = findButton('Deny');
    const allow = findButton('Allow');
    const rows = [
      // The client's tile, with the app's mark beside it
      page.getByText('C', {exact: true}),
      title,
      page.getByText('Signed in as liang@example.com'),
      page.getByText('Read your planning context'),
      page.getByText("You'll be returned to claude.ai"),
      page.getByText('Only allow this if you started the connection yourself.'),
      deny,
    ].map(locator => boxOf(locator.element()).top);
    expect(rows).toEqual([...rows].sort((first, second) => first - second));

    const tile = boxOf(page.getByText('C', {exact: true}).element());
    const mark = boxOf(document.querySelector('.fx-glow-pulse')!);
    expect(mark.top).toBe(tile.top);
    expect(mark.left).toBeGreaterThan(tile.right);
    expect(boxOf(deny.element()).right).toBeLessThan(
      boxOf(allow.element()).left,
    );
  });

  it("auth:CONS-2 the client's tile shows its logo, or the first letter of its name without one", async () => {
    const {rerender} = await renderConsent({clientLogoUrl: LOGO_URL});
    const findLogo = () => document.querySelector('img');
    const findLetter = () => page.getByText('C', {exact: true});

    expect(findLogo()?.getAttribute('src')).toBe(LOGO_URL);
    await expect.element(findLetter()).not.toBeInTheDocument();

    await rerender(
      <ConsentScreen
        request={SCENARIO_CONSENT_REQUEST}
        onDecision={async () => {}}
      />,
    );
    await expect.element(findLetter()).toBeInTheDocument();
    expect(findLogo()).toBeNull();
  });

  it('auth:CONS-3 auth:CONS-5 the list of what the client can do is the same whatever its scopes, which show under the buttons only when it has any', async () => {
    const {rerender} = await renderConsent({scopes: ['openid', 'email']});
    expect(findCapabilities()).toEqual(CAPABILITIES);
    const scope = page.getByText('email', {exact: true});
    expect(boxOf(scope.element()).top).toBeGreaterThan(
      boxOf(findButton('Allow').element()).bottom,
    );
    await expect.element(page.getByText('openid')).toBeInTheDocument();

    await rerender(
      <ConsentScreen
        request={{...SCENARIO_CONSENT_REQUEST, scopes: []}}
        onDecision={async () => {}}
      />,
    );
    await expect.element(page.getByText('Scopes')).not.toBeInTheDocument();
    expect(findCapabilities()).toEqual(CAPABILITIES);
  });

  /** Presses a decision, and tries both buttons again while it is saved. */
  const pressDecision = async (
    pressed: string,
    saving: string,
    other: string,
  ) => {
    const {promise: saved, resolve: finishSaving} =
      Promise.withResolvers<void>();
    const onDecision = vi.fn<(decision: ConsentDecision) => Promise<void>>(
      () => saved,
    );
    await renderConsent({}, onDecision);

    await findButton(pressed).click();

    await expect.element(findButton(saving)).toBeInTheDocument();
    const savingButton = findButton(saving).element();
    // daisyUI draws the spinner as a mask over an empty element
    expect(getComputedStyle(savingButton.firstElementChild!).maskImage).toMatch(
      /^url/,
    );
    const otherButton = findButton(other).element();
    await expect
      .poll(() => Number(getComputedStyle(otherButton).opacity))
      .toBeLessThan(1);
    (savingButton as HTMLElement).click();
    (otherButton as HTMLElement).click();
    finishSaving();
    await expect.element(findButton(pressed)).toBeInTheDocument();
    return onDecision.mock.calls;
  };

  it('auth:A2 auth:CONS-6 Allow is sent once, and both buttons wait while it is saved', async () => {
    expect(await pressDecision('Allow', 'Allowing…', 'Deny')).toEqual([
      [ConsentDecision.APPROVE],
    ]);
  });

  it('auth:A3 auth:CONS-6 Deny is sent once, and both buttons wait while it is saved', async () => {
    expect(await pressDecision('Deny', 'Denying…', 'Allow')).toEqual([
      [ConsentDecision.DENY],
    ]);
  });
});

describe('Invalid screen', () => {
  it('auth:ST-6 auth:CONS-7 auth:A4 says the link may have expired or been used and to start again, with a way to the board', async () => {
    await renderPage(<ConsentInvalidScreen />);

    await expect
      .element(
        page.getByRole('heading', {
          name: "This authorization link isn't valid",
        }),
      )
      .toBeInTheDocument();
    const explanation = page.getByText(
      'It may have expired or already been used. Go back to the app you were connecting and start again.',
    );
    const goHome = page.getByRole('link', {name: 'Go to Mars Workbench'});
    expect(boxOf(explanation.element()).bottom).toBeLessThan(
      boxOf(goHome.element()).top,
    );
    // `/` opens the board
    await expect.element(goHome).toHaveAttribute('href', '/');
  });
});
