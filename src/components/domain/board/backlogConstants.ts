import {ARM_DEBOUNCE_MS} from './taskCardConstants';

/** The most tasks the backlog's count shows; past it, it reads "8+". */
export const BACKLOG_COUNT_CAP = 8;

/** How long a queue's ↑ buttons ignore presses after one sends its step
    (BL-23): as long as ✓ Complete does after it appears. */
export const QUEUE_SEND_DEBOUNCE_MS = ARM_DEBOUNCE_MS;
