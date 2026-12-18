import type { ButtonBarMessages } from './types';

/** The English defaults. */
export const DEFAULT_BUTTON_BAR_MESSAGES: ButtonBarMessages = {
  more: 'More',
  flyoutHint: 'Right-click for more',
  flyoutName: (command) => `${command} and more`,
  makeFlyout: 'Make a flyout of it',
  removeFlyout: 'Take the flyout apart',
  instructions:
    'Press Enter for this item\'s options. Alt with an arrow key moves it, Alt+Home or Alt+End to either end of its group, ' +
    'Alt+Page Up and Alt+Page Down to the previous or next group or flyout. Delete removes it.',
  moveTo: (group, bar) => (bar ? `Move to ${group} (${bar})` : `Move to ${group}`),
  moveWithKeys: 'Move with the arrow keys',
  remove: 'Remove',
  rename: 'Rename',
  groupName: 'Group name',
  emptyName: 'A group needs a name.',
  removeGroup: 'Remove group',
  confirmRemoveGroup: (group, count) => `Remove ${group} and its ${count} button${count === 1 ? '' : 's'}?`,
  confirm: 'Remove',
  cancel: 'Cancel',
  addCommand: (group) => `Add a command to ${group}`,
  addGroup: 'Add group',
  reset: 'Reset',
  confirmReset: 'Reset this toolbar?',
  done: 'Done',
  filter: 'Filter commands',
  noCommands: 'No commands match.',
  uncategorized: 'Other',
  added: (command, group) => `${command} added to ${group}.`,
  removed: (command, group) => `${command} removed from ${group}.`,
  flyoutAdded: (command) => `${command} is a flyout now. Move other buttons into it.`,
  flyoutRemoved: (command) => `Flyout ${command} taken apart.`,
  groupAdded: (group) => `Group ${group} added.`,
  groupRenamed: (group) => `Group renamed to ${group}.`,
  groupRemoved: (group) => `Group ${group} removed.`,
  wasReset: 'Toolbar reset.',
  sortable: null,
};

export function buttonBarMessages(messages: Partial<ButtonBarMessages> | null | undefined): ButtonBarMessages {
  return messages ? { ...DEFAULT_BUTTON_BAR_MESSAGES, ...messages } : DEFAULT_BUTTON_BAR_MESSAGES;
}
