'use client';

import type {TaskItem} from '@/lib/db/tasks';
import {Popover} from '@/components/ui/overlay/Popover';
import {MoveToRows} from './MoveToRows';

interface MoveToPopoverProps {
  /** The card's one-off, which the rows move */
  task: TaskItem;
}

/**
 * Desktop Move-to popover, anchored to a matrix card: below it, or above when
 * the window has no room below. The row rules (tracked → Done only, no plan →
 * column rows disabled) live in MoveToRows, shared with the mobile sheet.
 */
export const MoveToPopover = ({task}: MoveToPopoverProps) => (
  <Popover className="min-w-[180px]">
    <MoveToRows task={task} variant="popover" />
  </Popover>
);
