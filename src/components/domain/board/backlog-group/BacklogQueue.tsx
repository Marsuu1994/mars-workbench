import {useRef, type RefObject} from 'react';
import {useTranslations} from 'next-intl';
import {ArrowUpIcon} from '@heroicons/react/24/outline';
import type {BoardCard} from '@/utils/boardCardUtils';
import {TASK_KIND_STYLE} from '@/components/domain/shared/taskKindStyle';
import {cn} from '@/components/ui/cn';
import {QUEUE_SEND_DEBOUNCE_MS} from '../backlogConstants';
import {useBoardPageContext} from '../BoardPageContext';
import {readPressClock} from '../motion/completionMotion';
import type {BacklogGroupVariant} from './BacklogGroup';

interface BacklogQueueProps {
  /** The steps behind the project's next one, in step order */
  cards: BoardCard[];
  variant: BacklogGroupVariant;
  /** The card's ↑ Todo, which takes the focus once the queue is empty */
  pullButtonRef: RefObject<HTMLButtonElement | null>;
}

// Literal classes only — never interpolate, Tailwind can't see it.
const ROW_TEXT_STYLE: Record<BacklogGroupVariant, string> = {
  desktop: 'text-[12.5px]',
  mobile: 'text-[13px]',
};

/**
 * A project's queue, opened from its card's +N more: one row per step behind
 * the next one, its number, its title and an ↑ that sends that step alone to
 * Todo. Rows are taller for a finger than for a mouse, whatever the width.
 */
export const BacklogQueue = ({
  cards,
  variant,
  pullButtonRef,
}: BacklogQueueProps) => {
  const t = useTranslations('Board.Backlog');
  const {pullToTodo} = useBoardPageContext();
  const listRef = useRef<HTMLOListElement>(null);
  const lastSentAtRef = useRef(-Infinity);

  const sendStep = (taskId: string, index: number) => {
    // The next row moves up under the pointer: a quick second press would
    // send that one too (BL-23)
    const now = readPressClock();
    if (now - lastSentAtRef.current < QUEUE_SEND_DEBOUNCE_MS) return;
    lastSentAtRef.current = now;

    // The pressed button leaves with its row, so focus moves on first (BL-26)
    const buttons = listRef.current?.querySelectorAll('button');
    const neighbour = buttons?.[index + 1] ?? buttons?.[index - 1];
    if (neighbour) neighbour.focus({preventScroll: true});
    else pullButtonRef.current?.focus();
    pullToTodo(taskId);
  };

  const renderSendButton = ({task}: BoardCard, index: number) => (
    <button
      type="button"
      onClick={() => sendStep(task.id, index)}
      aria-label={t('sendStepLabel', {title: task.title})}
      title={t('sendStepTooltip')}
      className={cn(
        // The box: 28px, framed like the card's ↑ Todo
        'relative ml-3 inline-flex size-7 flex-shrink-0 cursor-pointer items-center justify-center',
        'rounded-field border border-base-content/10 text-base-content/60',
        // The tap area: the row's whole height and its last 44px, counted from
        // inside the box's 1px border
        "before:absolute before:-inset-y-[7px] before:-right-[5px] before:-left-[13px] before:content-['']",
        // Hovered or pressed
        'hover:border-primary hover:text-primary active:border-primary active:text-primary',
        // For a finger: a 32px box, and the same tap area in its taller row
        'pointer-coarse:ml-2 pointer-coarse:size-8',
        'pointer-coarse:before:-inset-y-[9px] pointer-coarse:before:-left-[9px]',
      )}
    >
      <ArrowUpIcon className="size-3 stroke-2" />
    </button>
  );

  const renderRow = (card: BoardCard, index: number) => (
    <li
      key={card.task.id}
      className={cn(
        // The row: 40px with a mouse, 48px with a finger
        'relative flex h-10 items-center pr-1 pl-3 pointer-coarse:h-12',
        // Its text
        'text-base-content/72',
        ROW_TEXT_STYLE[variant],
        // The hairline above it, which the first row doesn't have
        "before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-base-content/6 before:content-['']",
        'first:before:hidden',
      )}
    >
      <span
        className={`mr-2.5 min-w-3.5 fx-num text-[10.5px] font-semibold ${TASK_KIND_STYLE[card.kind].text}`}
      >
        {card.task.instanceIndex}
      </span>
      <span className="min-w-0 flex-1 truncate">{card.task.title}</span>
      {renderSendButton(card, index)}
    </li>
  );

  return (
    <ol
      ref={listRef}
      className="fx-tucked mx-2 -mt-1 overflow-hidden rounded-b-box border border-t-0 border-base-content/10 bg-base-100/45 pt-1"
    >
      {cards.map(renderRow)}
    </ol>
  );
};
