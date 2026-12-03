// Spec: design/specs/design-console.md
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {cdp, commands, page, userEvent} from 'vitest/browser';
import {renderPage} from '../../../../test/component/renderPage';
import {
  endVideo,
  failVideo,
  installFakeVideo,
  isPlaying,
  advanceVideo,
  refuseAutoplay,
  restoreVideo,
  setInView,
} from '../../../../test/component/demoVideo';
import {DemosPage} from './DemosPage';
import {DEMOS, DemoCut} from './constants';

const DEMO = DEMOS[0];
const DESKTOP_VIEWPORT = {width: 1280, height: 800};
const MOBILE_VIEWPORT = {width: 390, height: 844};

/** The fade the corner button appears with (fx-fade-in), with room to end. */
const FADE_DONE_MS = 250;
/** How long a press is held before reading how the button looks. */
const PRESS_SETTLE_MS = 250;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Chromium's reduced-motion setting, as the user's system would set it. */
const setReducedMotion = (isReduced: boolean) =>
  cdp().send('Emulation.setEmulatedMedia', {
    features: [
      {name: 'prefers-reduced-motion', value: isReduced ? 'reduce' : ''},
    ],
  });

const renderPlayer = () => renderPage(<DemosPage demos={[DEMO]} />);

const findVideo = () => {
  const video = document.querySelector('video');
  if (!video) throw new Error('No video on the page');
  return video;
};
const findPoster = () => {
  const poster = document.querySelector('img');
  if (!poster) throw new Error('No poster on the page');
  return poster;
};
const findFrame = () => findVideo().parentElement as HTMLElement;
const isShown = (element: HTMLElement) => {
  const style = getComputedStyle(element);
  return style.visibility !== 'hidden' && style.opacity !== '0';
};
const findButtons = () => [...findFrame().querySelectorAll('button')];
const buttonLabel = () =>
  findButtons().map(button => button.getAttribute('aria-label'));

/** The corner button's fades still running. */
const runningFades = (button: Element) =>
  button
    .getAnimations()
    .filter(
      animation =>
        animation instanceof CSSAnimation &&
        animation.animationName === 'fx-fade-in' &&
        animation.playState === 'running',
    );

/** PL-10: the button shows only its icon; its name says what it does. */
const expectIconOnly = (button: Element) => {
  expect(button.textContent).toBe('');
  expect(button.querySelectorAll('svg')).toHaveLength(1);
};

const pressButton = (label: string) =>
  userEvent.click(page.getByRole('button', {name: label}));

/** Starts the video by bringing half of it into the window. */
const startVideo = async () => {
  setInView(0.5);
  await expect.poll(() => isPlaying(findVideo())).toBe(true);
};

beforeEach(() => {
  installFakeVideo();
});

afterEach(async () => {
  restoreVideo();
  await setReducedMotion(false);
  await page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height);
});

describe('which cut', () => {
  it('PL-1 PL-11 PL-2 PL-10 a wide window shows the desktop cut, muted and without controls, on its poster with no button', async () => {
    await renderPlayer();
    const video = findVideo();
    const {width, height} = findFrame().getBoundingClientRect();

    expect(video.getAttribute('src')).toBe(DEMO.cuts[DemoCut.DESKTOP].video);
    expect(width / height).toBeCloseTo(16 / 10, 1);
    expect(video.getAttribute('aria-label')).toBe(
      DEMO.cuts[DemoCut.DESKTOP].label,
    );
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(false);
    expect(video.controls).toBe(false);
    expect(video.playsInline).toBe(true);
    expect(video.disablePictureInPicture).toBe(true);
    expect(video.getAttribute('controlslist')).toContain('nofullscreen');
    expect(findPoster().getAttribute('src')).toBe(
      DEMO.cuts[DemoCut.DESKTOP].poster,
    );
    expect(isShown(findPoster())).toBe(true);
    expect(isShown(video)).toBe(false);
    expect(findButtons()).toHaveLength(0);
    expect(isPlaying(video)).toBe(false);
  });

  it('PL-1 PL-10 a window narrower than 768 px shows the mobile cut', async () => {
    await page.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height);
    await renderPlayer();
    const video = findVideo();
    const {width, height} = findFrame().getBoundingClientRect();

    expect(video.getAttribute('src')).toBe(DEMO.cuts[DemoCut.MOBILE].video);
    expect(width / height).toBeCloseTo(4 / 5, 1);
    expect(video.getAttribute('aria-label')).toBe(
      DEMO.cuts[DemoCut.MOBILE].label,
    );
    expect(findPoster().getAttribute('src')).toBe(
      DEMO.cuts[DemoCut.MOBILE].poster,
    );
  });

  it('PL-9 crossing 768 px switches the cut and starts again from its poster', async () => {
    await renderPlayer();
    await startVideo();

    await page.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height);

    await expect
      .poll(() => findVideo().getAttribute('src'))
      .toBe(DEMO.cuts[DemoCut.MOBILE].video);
    expect(isPlaying(findVideo())).toBe(false);
    expect(isShown(findPoster())).toBe(true);
    expect(findPoster().getAttribute('src')).toBe(
      DEMO.cuts[DemoCut.MOBILE].poster,
    );
    expect(findButtons()).toHaveLength(0);
  });
});

describe('playing', () => {
  it('PL-3 FX-1 the video starts once half of it is in the window, with Pause fading in', async () => {
    await renderPlayer();
    const video = findVideo();
    setInView(0.4);
    await sleep(FADE_DONE_MS);
    expect(isPlaying(video)).toBe(false);
    expect(findButtons()).toHaveLength(0);

    setInView(0.5);

    await expect.poll(() => isPlaying(video)).toBe(true);
    expect(video.currentTime).toBe(0);
    await expect.poll(buttonLabel).toEqual(['Pause demo video']);
    expect(isShown(video)).toBe(true);
    expect(isShown(findPoster())).toBe(false);
    expect(runningFades(findButtons()[0])).toHaveLength(1);
  });

  it('PL-4 less than half in the window pauses it, and half back goes on from there', async () => {
    await renderPlayer();
    const video = findVideo();
    await startVideo();
    advanceVideo(video, 12);

    setInView(0.3);
    await expect.poll(() => isPlaying(video)).toBe(false);
    expect(buttonLabel()).toEqual(['Pause demo video']);

    setInView(0.6);
    await expect.poll(() => isPlaying(video)).toBe(true);
    expect(video.currentTime).toBe(12);
    expect(buttonLabel()).toEqual(['Pause demo video']);
  });

  it('PL-5 PL-10 A5 A6 FX-1 Pause holds through leaving the window, Play goes on, and the icon changes at once', async () => {
    await renderPlayer();
    const video = findVideo();
    await startVideo();
    advanceVideo(video, 8);
    await sleep(FADE_DONE_MS);
    const button = findButtons()[0];

    await pressButton('Pause demo video');
    await expect.poll(() => isPlaying(video)).toBe(false);
    expect(buttonLabel()).toEqual(['Play demo video']);
    expectIconOnly(button);
    expect(findButtons()[0]).toBe(button);
    expect(runningFades(button)).toHaveLength(0);

    setInView(0);
    setInView(1);
    await sleep(FADE_DONE_MS);
    expect(isPlaying(video)).toBe(false);
    expect(buttonLabel()).toEqual(['Play demo video']);

    await pressButton('Play demo video');
    await expect.poll(() => isPlaying(video)).toBe(true);
    expect(video.currentTime).toBe(8);
    expect(buttonLabel()).toEqual(['Pause demo video']);
    expectIconOnly(findButtons()[0]);
    expect(runningFades(findButtons()[0])).toHaveLength(0);
  });

  it('PL-6 PL-10 A7 FX-1 at its end the video keeps its last frame with only Replay, fading in, which plays it again', async () => {
    await renderPlayer();
    const video = findVideo();
    await startVideo();
    advanceVideo(video, 34);
    await sleep(FADE_DONE_MS);

    endVideo(video);

    await expect.poll(buttonLabel).toEqual(['Replay demo video']);
    expectIconOnly(findButtons()[0]);
    expect(runningFades(findButtons()[0])).toHaveLength(1);
    expect(isShown(video)).toBe(true);
    expect(isShown(findPoster())).toBe(false);
    expect(findFrame().querySelectorAll('button')).toHaveLength(1);

    await sleep(FADE_DONE_MS);
    await pressButton('Replay demo video');

    await expect.poll(() => isPlaying(video)).toBe(true);
    expect(video.currentTime).toBe(0);
    expect(buttonLabel()).toEqual(['Pause demo video']);
    expect(runningFades(findButtons()[0])).toHaveLength(0);
  });
});

describe('waiting for a press', () => {
  it('PL-7 A6 FX-1 under reduced motion the video waits on its poster with Play, which appears at once', async () => {
    await setReducedMotion(true);
    await renderPlayer();
    const video = findVideo();

    setInView(1);
    await expect.poll(buttonLabel).toEqual(['Play demo video']);
    await sleep(FADE_DONE_MS);
    expect(isPlaying(video)).toBe(false);
    expect(isShown(findPoster())).toBe(true);
    expect(getComputedStyle(findButtons()[0]).animationName).toBe('none');

    await pressButton('Play demo video');
    await expect.poll(() => isPlaying(video)).toBe(true);
    expect(buttonLabel()).toEqual(['Pause demo video']);
  });

  it('PL-7 A6 FX-1 a browser that refuses to start the video by itself gets Play, fading in, which starts it', async () => {
    refuseAutoplay();
    await renderPlayer();
    const video = findVideo();

    setInView(1);
    await expect.poll(buttonLabel).toEqual(['Play demo video']);
    expect(runningFades(findButtons()[0])).toHaveLength(1);
    expect(isPlaying(video)).toBe(false);
    expect(isShown(findPoster())).toBe(true);

    await pressButton('Play demo video');
    await expect.poll(() => isPlaying(video)).toBe(true);
    expect(buttonLabel()).toEqual(['Pause demo video']);
  });

  it('PL-8 a video that fails to load shows its poster and no button', async () => {
    await renderPlayer();
    const video = findVideo();
    await startVideo();
    await expect.poll(buttonLabel).toEqual(['Pause demo video']);

    failVideo(video);

    await expect.poll(() => findButtons()).toHaveLength(0);
    expect(isShown(findPoster())).toBe(true);
    expect(isShown(video)).toBe(false);
  });
});

describe('the press', () => {
  /** How the corner button looks while held, then lets go. */
  const transformWhileHeld = async () => {
    const button = findButtons()[0];
    button.dataset.pressProbe = '';
    try {
      await commands.holdPointer('[data-press-probe]');
      await sleep(PRESS_SETTLE_MS);
      return getComputedStyle(button).transform;
    } finally {
      await commands.releasePointer();
      delete button.dataset.pressProbe;
    }
  };

  it('FX-2 the corner button shrinks a little while held and comes back when let go', async () => {
    await renderPlayer();
    await startVideo();
    await sleep(FADE_DONE_MS);

    expect(await transformWhileHeld()).toBe('matrix(0.97, 0, 0, 0.97, 0, 0)');
    await expect
      .poll(() => getComputedStyle(findButtons()[0]).transform)
      .toBe('none');
  });

  it('FX-2 under reduced motion the corner button does not shrink', async () => {
    await setReducedMotion(true);
    await renderPlayer();
    setInView(1);
    await expect.poll(buttonLabel).toEqual(['Play demo video']);

    expect(await transformWhileHeld()).toBe('none');
  });
});
