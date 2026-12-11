import type { SortableAnnouncement, SortableMessages } from './types';

const where = (a: SortableAnnouncement) => `position ${a.position} of ${a.count}${a.list ? ` in ${a.list}` : ''}`;

/** The English defaults. A consumer's `messages` replaces any of them (F10). */
export const DEFAULT_SORTABLE_MESSAGES: SortableMessages = {
  instructions:
    'To move this item, press Alt with an arrow key, Alt+Home or Alt+End. Alt+Page Up and Alt+Page Down move it to the previous or next list. ' +
    'On a handle, Space picks the item up: then the arrow keys move it, Enter drops it and Escape puts it back.',
  handle: (item) => `Move ${item}`,
  pickedUp: (a) => `${a.item}, picked up, ${where(a)}. Use the arrow keys to move it, Enter to drop it, Escape to cancel.`,
  moving: (a) => `${a.item}, ${where(a)}.`,
  moved: (a) => `${a.item} moved to ${where(a)}.`,
  cancelled: (a) => `${a.item}: move cancelled, back at ${where(a)}.`,
  refused: (a) => `${a.item} cannot be moved there.`,
};

/** The consumer's messages over the defaults. */
export function sortableMessages(messages: Partial<SortableMessages> | null | undefined): SortableMessages {
  return messages ? { ...DEFAULT_SORTABLE_MESSAGES, ...messages } : DEFAULT_SORTABLE_MESSAGES;
}
