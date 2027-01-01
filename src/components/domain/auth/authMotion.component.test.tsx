// Spec: design/specs/auth.md
import {afterEach, describe, expect, it} from 'vitest';
import {SCENARIO_CONSENT_REQUEST} from '@/app/design/scenarios/auth/fixtures';
import {setReducedMotion} from '../../../../test/component/reducedMotion';
import {renderPage} from '../../../../test/component/renderPage';
import {ConsentInvalidScreen} from './ConsentInvalidScreen';
import {ConsentScreen} from './ConsentScreen';
import {LoginScreen} from './LoginScreen';

const SIGN_IN = (
  <LoginScreen hasSignInFailed={false} onGoogleSignIn={() => {}} />
);
const CONSENT = (
  <ConsentScreen
    request={SCENARIO_CONSENT_REQUEST}
    onDecision={async () => {}}
  />
);
const INVALID = <ConsentInvalidScreen />;

/** The playing animations of one name, and the element each plays on. */
const findAnimations = (name: string) =>
  document.getAnimations().flatMap(animation => {
    const {effect} = animation;
    return animation instanceof CSSAnimation &&
      animation.animationName === name &&
      effect instanceof KeyframeEffect
      ? [{animation, effect, element: effect.target!}]
      : [];
  });
const topOf = (element: Element) => element.getBoundingClientRect().top;

/** How many loops of a name each screen plays. */
const countLoops = async (name: string) => {
  const counts: number[] = [];
  for (const screen of [SIGN_IN, CONSENT, INVALID]) {
    const {unmount} = await renderPage(screen);
    counts.push(
      findAnimations(name).filter(
        ({effect}) => effect.getTiming().iterations === Infinity,
      ).length,
    );
    await unmount();
  }
  return counts;
};

afterEach(() => setReducedMotion(false));

describe('Motion on the sign-in and consent pages', () => {
  it('auth:FX-1 the parts of each screen fade in, the top ones first, and stay', async () => {
    for (const screen of [SIGN_IN, CONSENT, INVALID]) {
      const {unmount} = await renderPage(screen);
      const entrances = findAnimations('fadeUp');
      expect(entrances.length).toBeGreaterThan(1);
      const delays = entrances
        .toSorted(
          (first, second) => topOf(first.element) - topOf(second.element),
        )
        .map(({effect}) => Number(effect.getTiming().delay));
      expect(delays).toEqual(
        delays.toSorted((first, second) => first - second),
      );
      expect(delays.at(-1)).toBeGreaterThan(delays[0]);

      for (const {animation} of entrances) animation.finish();
      for (const {element} of entrances) {
        expect(getComputedStyle(element).opacity).toBe('1');
      }
      await unmount();
    }
  });

  it('auth:FX-2 the grid behind every screen moves the whole time, and stands still under reduced motion', async () => {
    expect(await countLoops('fx-grid-flow')).toEqual([1, 1, 1]);
    await setReducedMotion(true);
    expect(await countLoops('fx-grid-flow')).toEqual([0, 0, 0]);
  });

  it("auth:FX-3 the shadow around the app's mark fades in and out where the mark shows, and holds still at full strength under reduced motion", async () => {
    expect(await countLoops('fx-breathe')).toEqual([1, 1, 0]);
    for (const screen of [SIGN_IN, CONSENT]) {
      const {unmount} = await renderPage(screen);
      const [{element: mark}] = findAnimations('fx-breathe');
      await setReducedMotion(true);
      expect(findAnimations('fx-breathe')).toEqual([]);
      expect(getComputedStyle(mark, '::after').opacity).toBe('1');
      await setReducedMotion(false);
      await unmount();
    }
  });
});
