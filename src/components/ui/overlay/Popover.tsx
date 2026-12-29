'use client';

import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {cn} from '../cn';

type PopoverSide = 'below' | 'above';

interface PopoverPlacement {
  side: PopoverSide;
  /** From the panel's static position to its place beside the anchor */
  offsetX: number;
  offsetY: number;
}

interface PopoverProps {
  /** Which edge of the (position:relative) anchor to hug */
  align?: 'right' | 'left';
  className?: string;
  children: ReactNode;
}

/** The gap between the anchor and the panel, in pixels. */
const PANEL_GAP = 6;

const UNPLACED: PopoverPlacement = {side: 'below', offsetX: 0, offsetY: 0};

/** The arrow notch, on the panel's edge that faces the anchor. */
const NOTCH_CLASS: Record<PopoverSide, string> = {
  below: '-top-[6px] border-l border-t',
  above: '-bottom-[6px] border-r border-b',
};

/**
 * Anchored popover panel: renders below its parent with an arrow notch, or
 * above it when the window has no room below, and swallows clicks so the
 * anchor's handlers don't fire. The click-away layer stays page-level
 * (outside any Draggable) per the matrix pattern — this component only owns
 * the panel chrome.
 *
 * The panel is `position: fixed`, so it escapes an ancestor's scroll clipping
 * (a quadrant's overflow-y-auto card list) without a portal: only the
 * viewport (or a [contain:layout] ancestor such as a Design Console frame)
 * can clip it. Its static position ignores how far that list is scrolled, so
 * the panel is measured against the anchor and moved beside it. Staying in
 * the tree keeps it inside the frame's InteractionShield.
 */
export const Popover = ({
  align = 'right',
  className,
  children,
}: PopoverProps) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [{side, offsetX, offsetY}, setPlacement] = useState(UNPLACED);

  // Before the first paint, so the panel never jumps. Once is enough: the
  // page doesn't scroll under the click-away layer.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const anchor = panel?.parentElement;
    if (!panel || !anchor) return;
    const anchorBox = anchor.getBoundingClientRect();
    const panelBox = panel.getBoundingClientRect();

    const roomAbove = anchorBox.top;
    const roomBelow = window.innerHeight - anchorBox.bottom;
    const isAbove =
      panelBox.height + PANEL_GAP > roomBelow && roomAbove > roomBelow;
    const top = isAbove
      ? anchorBox.top - PANEL_GAP - panelBox.height
      : anchorBox.bottom + PANEL_GAP;
    const left =
      align === 'right' ? anchorBox.right - panelBox.width : anchorBox.left;
    setPlacement({
      side: isAbove ? 'above' : 'below',
      offsetX: left - panelBox.left,
      offsetY: top - panelBox.top,
    });
  }, [align]);

  return (
    <div
      ref={panelRef}
      style={{translate: `${offsetX}px ${offsetY}px`}}
      className={cn(
        'fixed z-50 rounded-card border border-base-content/10 bg-base-100 p-3 shadow-xl',
        className,
      )}
      onClick={event => event.stopPropagation()}
    >
      <span
        className={cn(
          'absolute size-2.5 rotate-45 bg-base-100 border-base-content/10',
          NOTCH_CLASS[side],
          align === 'right' ? 'right-5' : 'left-5',
        )}
      />
      {children}
    </div>
  );
};
