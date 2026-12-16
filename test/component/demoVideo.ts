/**
 * The browser edges a demo player stands on, faked for component tests: how
 * much of the video is in the window (IntersectionObserver) and the video
 * itself (HTMLMediaElement), since Chromium here can't decode the MP4s and a
 * test can't wait out a real 34-second video. A test moves the video into
 * and out of the window with `setInView`, reads whether it plays with
 * `isPlaying`, and ends it or fails its load with `endVideo` / `failVideo`.
 *
 * Like a browser that won't start a video by itself, `play()` refuses with
 * NotAllowedError after `refuseAutoplay`, until the page is pressed.
 */

interface FakeMedia {
  paused: boolean;
  currentTime: number;
}

const media = new WeakMap<HTMLMediaElement, FakeMedia>();
const observers = new Set<FakeIntersectionObserver>();
let isDispatching = false;
let refusesAutoplay = false;

/** A press on the page lets play() start a video (user activation). */
const allowAutoplay = () => {
  refusesAutoplay = false;
};

const mediaOf = (element: HTMLMediaElement) => {
  let state = media.get(element);
  if (!state) {
    state = {paused: true, currentTime: 0};
    media.set(element, state);
  }
  return state;
};

const dispatch = (element: HTMLMediaElement, type: string) => {
  isDispatching = true;
  try {
    element.dispatchEvent(new Event(type));
  } finally {
    isDispatching = false;
  }
};

class FakeIntersectionObserver {
  readonly targets = new Set<Element>();

  constructor(private readonly callback: IntersectionObserverCallback) {}

  observe(target: Element) {
    this.targets.add(target);
    observers.add(this);
  }

  unobserve(target: Element) {
    this.targets.delete(target);
  }

  disconnect() {
    this.targets.clear();
    observers.delete(this);
  }

  takeRecords() {
    return [];
  }

  notify(ratio: number) {
    const entries = [...this.targets].map(
      target =>
        ({target, intersectionRatio: ratio}) as IntersectionObserverEntry,
    );
    if (entries.length > 0) {
      this.callback(entries, this as unknown as IntersectionObserver);
    }
  }
}

const original = {
  intersectionObserver: window.IntersectionObserver,
  play: HTMLMediaElement.prototype.play,
  pause: HTMLMediaElement.prototype.pause,
  paused: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'paused'),
  currentTime: Object.getOwnPropertyDescriptor(
    HTMLMediaElement.prototype,
    'currentTime',
  ),
};

/** The real load fails (no codec, no file): its error event never reaches
    the page, only the ones a test sends with failVideo. */
const stopRealLoadErrors = (event: Event) => {
  if (event.target instanceof HTMLMediaElement && !isDispatching) {
    event.stopImmediatePropagation();
  }
};

export const installFakeVideo = () => {
  window.IntersectionObserver =
    FakeIntersectionObserver as unknown as typeof IntersectionObserver;
  HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
    if (refusesAutoplay) {
      return Promise.reject(
        new DOMException('play() needs a press', 'NotAllowedError'),
      );
    }
    const state = mediaOf(this);
    if (state.paused) {
      state.paused = false;
      dispatch(this, 'playing');
    }
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function pause(this: HTMLMediaElement) {
    mediaOf(this).paused = true;
  };
  Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
    configurable: true,
    get(this: HTMLMediaElement) {
      return mediaOf(this).paused;
    },
  });
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
    configurable: true,
    get(this: HTMLMediaElement) {
      return mediaOf(this).currentTime;
    },
    set(this: HTMLMediaElement, time: number) {
      mediaOf(this).currentTime = time;
    },
  });
  window.addEventListener('error', stopRealLoadErrors, true);
  window.addEventListener('pointerdown', allowAutoplay, true);
};

export const restoreVideo = () => {
  window.IntersectionObserver = original.intersectionObserver;
  HTMLMediaElement.prototype.play = original.play;
  HTMLMediaElement.prototype.pause = original.pause;
  if (original.paused) {
    Object.defineProperty(
      HTMLMediaElement.prototype,
      'paused',
      original.paused,
    );
  }
  if (original.currentTime) {
    Object.defineProperty(
      HTMLMediaElement.prototype,
      'currentTime',
      original.currentTime,
    );
  }
  window.removeEventListener('error', stopRealLoadErrors, true);
  window.removeEventListener('pointerdown', allowAutoplay, true);
  observers.clear();
  refusesAutoplay = false;
};

/** Makes play() refuse until the page is pressed, as a browser can. */
export const refuseAutoplay = () => {
  refusesAutoplay = true;
};

/** Tells every player how much of it is in the window (0 to 1). */
export const setInView = (ratio: number) => {
  for (const observer of observers) observer.notify(ratio);
};

export const isPlaying = (element: HTMLMediaElement) =>
  !mediaOf(element).paused;

/** Moves a playing video along, as time passing would. */
export const advanceVideo = (element: HTMLMediaElement, seconds: number) => {
  mediaOf(element).currentTime += seconds;
};

/** The video plays to its end and stops on its last frame. */
export const endVideo = (element: HTMLMediaElement) => {
  mediaOf(element).paused = true;
  dispatch(element, 'ended');
};

/** The video's file fails to load. */
export const failVideo = (element: HTMLMediaElement) => {
  mediaOf(element).paused = true;
  dispatch(element, 'error');
};
