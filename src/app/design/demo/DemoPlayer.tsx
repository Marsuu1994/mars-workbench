'use client';

import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {ArrowPathIcon, PauseIcon, PlayIcon} from '@heroicons/react/24/outline';
import {DEMO_IN_VIEW_RATIO, DemoCut, type Demo} from './constants';

/** Where the video is: on its poster, started (playing or paused), at its
    end, or failed to load. */
enum Phase {
  POSTER = 'poster',
  STARTED = 'started',
  ENDED = 'ended',
  FAILED = 'failed',
}

/** What the corner button does. */
enum ButtonAction {
  PAUSE = 'pause',
  PLAY = 'play',
  REPLAY = 'replay',
}

const BUTTON_LABEL: Record<ButtonAction, string> = {
  [ButtonAction.PAUSE]: 'Pause demo video',
  [ButtonAction.PLAY]: 'Play demo video',
  [ButtonAction.REPLAY]: 'Replay demo video',
};

const BUTTON_ICON: Record<ButtonAction, typeof PlayIcon> = {
  [ButtonAction.PAUSE]: PauseIcon,
  [ButtonAction.PLAY]: PlayIcon,
  [ButtonAction.REPLAY]: ArrowPathIcon,
};

const CUT_FRAME: Record<DemoCut, {aspect: string; corner: string}> = {
  [DemoCut.DESKTOP]: {aspect: 'aspect-[16/10]', corner: 'right-3 bottom-3'},
  [DemoCut.MOBILE]: {aspect: 'aspect-[4/5]', corner: 'right-2.5 bottom-2.5'},
};

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const subscribeToReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

/** True when the system asks for reduced motion; false on the server. */
const useReducedMotion = () =>
  useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );

interface DemoPlayerProps {
  demo: Demo;
  cut: DemoCut;
}

/**
 * A demo's video, played once as the user scrolls to it: its poster until at
 * least half of it is in the window, then the video, muted and without
 * controls of its own. It pauses while less than half of it is in the window.
 * One button in the corner pauses, plays and replays it. A new demo or a new
 * cut mounts a new player (the caller keys it), so each starts from its
 * poster.
 */
export const DemoPlayer = ({demo, cut}: DemoPlayerProps) => {
  const {video, poster, label} = demo.cuts[cut];
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState(Phase.POSTER);
  const [isHalfInView, setIsHalfInView] = useState(false);
  const [isAutoplayRefused, setIsAutoplayRefused] = useState(false);
  const [isPausedByPress, setIsPausedByPress] = useState(false);
  const [isStartPressed, setIsStartPressed] = useState(false);
  // The button fades in each time it appears where there was none (a new
  // element) and when the video reaches its end (a new key). A press keeps
  // the element, so its icon changes at once.
  const [endCount, setEndCount] = useState(0);

  const waitsForPress =
    (isReducedMotion || isAutoplayRefused) && !isStartPressed;
  const shouldPlay =
    isHalfInView &&
    !waitsForPress &&
    !isPausedByPress &&
    (phase === Phase.POSTER || phase === Phase.STARTED);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new IntersectionObserver(
      entries => {
        const latest = entries[entries.length - 1];
        setIsHalfInView(latest.intersectionRatio >= DEMO_IN_VIEW_RATIO);
      },
      {threshold: DEMO_IN_VIEW_RATIO},
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  // A browser pauses a video taken off the page too; saying so stops it at
  // once, whatever its load is doing
  useEffect(() => {
    const element = videoRef.current;
    return () => element?.pause();
  }, []);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (!shouldPlay) {
      element.pause();
      return;
    }
    // Workaround (React, facebook/react#10389): the server's HTML never
    // carries the muted attribute, and a browser refuses to start a video
    // with sound by itself, so the property is set again before each start.
    element.muted = true;
    element.play().catch((error: unknown) => {
      // A browser that won't start a video without a press waits for one;
      // a pause that interrupts the start, or a video that can't load
      // (the error event says so), needs nothing here.
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setIsAutoplayRefused(true);
      }
    });
  }, [shouldPlay]);

  const getButtonAction = (): ButtonAction | null => {
    switch (phase) {
      case Phase.FAILED:
        return null;
      case Phase.ENDED:
        return ButtonAction.REPLAY;
      case Phase.POSTER:
        return waitsForPress ? ButtonAction.PLAY : null;
      case Phase.STARTED:
        return isPausedByPress || waitsForPress
          ? ButtonAction.PLAY
          : ButtonAction.PAUSE;
      default: {
        const unhandled: never = phase;
        throw new Error(`Unhandled phase: ${unhandled}`);
      }
    }
  };

  const pressButton = (action: ButtonAction) => {
    switch (action) {
      case ButtonAction.PAUSE:
        setIsPausedByPress(true);
        return;
      case ButtonAction.PLAY:
        setIsPausedByPress(false);
        setIsStartPressed(true);
        return;
      case ButtonAction.REPLAY:
        if (videoRef.current) videoRef.current.currentTime = 0;
        setIsPausedByPress(false);
        setPhase(Phase.STARTED);
        return;
      default: {
        const unhandled: never = action;
        throw new Error(`Unhandled action: ${unhandled}`);
      }
    }
  };

  const handleEnded = () => {
    setPhase(Phase.ENDED);
    setEndCount(count => count + 1);
  };

  const isStarted = phase === Phase.STARTED || phase === Phase.ENDED;
  const {aspect, corner} = CUT_FRAME[cut];

  const renderButton = () => {
    const action = getButtonAction();
    if (!action) return null;
    const Icon = BUTTON_ICON[action];
    return (
      <button
        key={endCount}
        type="button"
        aria-label={BUTTON_LABEL[action]}
        onClick={() => pressButton(action)}
        className={`fx-fade-in fx-press absolute grid size-9 place-items-center rounded-field border border-base-content/30 bg-base-100/80 text-base-content backdrop-blur [--fx-press-scale:0.97] hover:bg-base-100/95 ${corner}`}
      >
        <Icon className="size-4" />
      </button>
    );
  };

  return (
    <div
      ref={frameRef}
      className={`relative overflow-hidden rounded-box border border-base-content/10 bg-base-300 ${aspect}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a still that the video covers, already sized for its cut */}
      <img
        src={poster}
        alt=""
        className={`absolute inset-0 size-full object-cover ${isStarted ? 'invisible' : ''}`}
      />
      <video
        ref={videoRef}
        src={video}
        aria-label={label}
        muted
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        controlsList="nofullscreen nodownload noremoteplayback"
        preload="auto"
        onPlaying={() => setPhase(Phase.STARTED)}
        onEnded={handleEnded}
        onError={() => setPhase(Phase.FAILED)}
        className={`absolute inset-0 size-full object-cover ${isStarted ? '' : 'opacity-0'}`}
      />
      {renderButton()}
    </div>
  );
};
