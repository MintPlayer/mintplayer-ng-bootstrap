import { announceToPage } from '@mintplayer/ui-core/announce';
import { defineCore, type CoreApi } from '@mintplayer/ui-core/component';
import { attachDropdownMenu, dropdownItemDisabled, dropdownMenuItems } from '@mintplayer/ui-core/dropdown-menu';
import { computeOverflowIds, computeOverflowOrder, observeOverflow, type OverflowLayout } from '@mintplayer/ui-core/overflow';
import { OverlayPresence, phaseState, placeBeside, trackBeside } from '@mintplayer/ui-core/overlay';
import { attachSortableHint, connectedSortableLists, SORTABLE_DRAGGING_ATTR, SORTABLE_HELP_CLASS, SortableList, sortableListAround, type SortableMove } from '@mintplayer/ui-core/sortable';
import { buttonBarMessages } from './messages';
import type { ButtonBarButton, ButtonBarChange, ButtonBarClick, ButtonBarCommand, ButtonBarGroup } from './types';
import {
  BUTTON_BAR_ACTION_ATTR,
  BUTTON_BAR_BUTTON_ATTR,
  BUTTON_BAR_GROUP_ATTR,
  BUTTON_BAR_MEASURE_ATTR,
  BUTTON_BAR_PANEL_ATTR,
  BUTTON_BAR_STOP_ATTR,
  connectButtonBar,
  filterCommands,
  INITIAL_STATE,
  positionKey,
  wraps,
  type ButtonBarInputs,
  type ButtonBarLines,
  type ButtonBarMenuKind,
  type ButtonBarState,
  type ButtonBarView,
} from './view';

/**
 * The button bar (#483 D6, D7): a toolbar drawn from data, whose buttons that do not fit move into a
 * "More" menu (the overflow core, priority-nav's math with groups), and whose customize mode lets the
 * user add, remove, move and regroup buttons. It reports every change and applies none.
 *
 * No-JS: Tier 2. The server renders every button disabled (a command is script, Q16), on one clipped
 * row unless the bar wraps (Q20); the toolbar role, the roving tab stop and the measuring come with
 * hydration.
 */

export interface ButtonBarEvents {
  /** A use-mode press on an enabled command (the bar or its "More" menu). */
  buttonClick: ButtonBarClick;
  /** A customize-mode change, for `applyButtonBarChange`. */
  customizeChange: ButtonBarChange;
}

type Api = CoreApi<ButtonBarInputs, ButtonBarState, ButtonBarEvents>;

/** Where an open "Move to" entry leads. */
interface Target {
  readonly list: SortableList;
  readonly bar: Element | null;
}

let bars = 0;

/** Every inline editor and question closed. */
const NO_EDITORS = { renaming: null, renameInvalid: false, confirming: null, confirmingReset: false, adding: false, addInvalid: false } as const;

const sameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((key, i) => key === b[i]);
const indexOf = (element: Element | null, attr: string) => Number(element?.getAttribute(attr) ?? -1);

/** What would let a copy of a button answer for the button: its ids, its place in the bar, the drag's marks. */
const IDENTITY = /^(id|tabindex|aria-describedby|aria-controls|data-bb-.*|data-sortable-.*)$/;

/**
 * The button as the pointer drags it along (#485): a copy that looks the same and answers to nothing. The
 * ghost it goes in is hidden from screen readers already. A group keeps its name as its ghost, because a
 * copy of all its buttons would cover the place it is dragged to.
 */
function buttonGhost(button: HTMLElement): HTMLElement {
  const copy = button.cloneNode(true) as HTMLElement;
  [copy, ...copy.querySelectorAll('*')].map((element) =>
    element
      .getAttributeNames()
      .filter((name) => IDENTITY.test(name))
      .map((name) => element.removeAttribute(name)),
  );
  copy.setAttribute('inert', '');
  return copy;
}

function attachButtonBar(api: Api): () => void {
  const host = api.host;
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const own = `mp-button-bar-${++bars}`;
  const m = () => buttonBarMessages(api.inputs().messages);
  const say = (text: string) => announceToPage(doc, text);
  const connectKey = () => api.inputs().connect ?? own;
  const commandOf = (button: ButtonBarButton | undefined): ButtonBarCommand | undefined =>
    button ? (api.inputs().commands.find((command) => command.id === button.command) ?? { id: button.command, label: button.command }) : undefined;
  const groupAt = (g: number): ButtonBarGroup | undefined => api.inputs().groups[g];
  const strip = () => host.querySelector<HTMLElement>(':scope > .button-bar-strip');
  const vertical = () => api.inputs().orientation === 'vertical';
  const rtl = () => win?.getComputedStyle(host).direction === 'rtl';
  const emit = (change: ButtonBarChange) => api.emit('customizeChange', change);

  /* ----- focus that waits for the consumer's re-render ----- */

  let stopFocus: () => void = () => undefined;
  /**
   * Focus what `find` returns, now or after the render that adds it, and again when a render replaces
   * it: a group whose buttons or name changed is a new object, so a front draws it anew. Watches the
   * page, since "Move to" lands in another bar. Lets go once focus is somewhere the user put it.
   */
  const focusSoon = (find: () => HTMLElement | null) => {
    stopFocus();
    let placed = false;
    const attempt = () => {
      if (placed && doc.activeElement && doc.activeElement !== doc.body) return;
      const element = find();
      if (!element) return;
      element.focus({ preventScroll: true });
      placed = true;
    };
    attempt();
    const observer = new MutationObserver(attempt);
    observer.observe(host.getRootNode(), {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [BUTTON_BAR_ACTION_ATTR, BUTTON_BAR_GROUP_ATTR, BUTTON_BAR_BUTTON_ATTR],
    });
    const timer = setTimeout(() => stopFocus(), 1000);
    stopFocus = () => {
      observer.disconnect();
      clearTimeout(timer);
      stopFocus = () => undefined;
    };
  };
  const byAction = (action: string, g?: number, b?: number) => () =>
    [...host.querySelectorAll<HTMLElement>(`[${BUTTON_BAR_ACTION_ATTR}="${action}"]`)].find(
      (element) => (g === undefined || indexOf(element, BUTTON_BAR_GROUP_ATTR) === g) && (b === undefined || indexOf(element, BUTTON_BAR_BUTTON_ATTR) === b),
    ) ?? null;

  /** After the button at `g:b` went elsewhere: the next one, else the previous, else the group's "Add command". */
  const focusAfterButton = (g: number, b: number, left: number) => focusSoon(left > 0 ? byAction('button-menu', g, Math.min(b, left - 1)) : byAction('add-command', g));
  const focusAfterGroup = (g: number, left: number) => focusSoon(left > 0 ? byAction('group-menu', Math.max(0, g - 1)) : byAction('add-group'));

  /* ----- measuring: where a wrapping bar's groups break into lines ----- */

  const boxes = () => [...(strip()?.querySelectorAll<HTMLElement>(':scope > .button-bar-group > .button-bar-buttons') ?? [])];
  const measureLines = (): ButtonBarLines[] => {
    const across = vertical();
    const lineOf = (element: Element) => Math.round(across ? element.getBoundingClientRect().left : element.getBoundingClientRect().top);
    return boxes().flatMap((box) => {
      const at = [...box.children].map(lineOf);
      if (new Set(at).size < 2) return [];
      return [{ group: indexOf(box.parentElement as HTMLElement, BUTTON_BAR_GROUP_ATTR), firstEnd: at.lastIndexOf(at[0]), lastStart: at.indexOf(at[at.length - 1]) }];
    });
  };
  const lineKey = (lines: readonly ButtonBarLines[]) => lines.map((line) => [line.group, line.firstEnd, line.lastStart].join(':')).join(' ');

  /* ----- measuring (use mode, one row) ----- */

  const measure = () => {
    const state = api.state();
    const inputs = api.inputs();
    if (state.mode === 'customize' || wraps(inputs)) {
      const lines = measureLines();
      if (state.overflow.length || lineKey(lines) !== lineKey(state.lines)) api.setState({ overflow: [], lines });
      return;
    }
    const row = strip();
    const wrapper = host.querySelector<HTMLElement>(':scope > .button-bar-measure-wrapper');
    if (!row || !wrapper) return;
    const flipped = rtl();
    const across = vertical();
    const size = (r: DOMRect) => (across ? r.height : r.width);
    const start = (r: DOMRect) => (across ? r.top : flipped ? -r.right : r.left);
    const end = (r: DOMRect) => (across ? r.bottom : flipped ? -r.left : r.right);
    const rects = new Map([...wrapper.querySelectorAll(`[${BUTTON_BAR_MEASURE_ATTR}]`)].map((el) => [el.getAttribute(BUTTON_BAR_MEASURE_ATTR) as string, el.getBoundingClientRect()]));
    const more = rects.get('more');
    const keys = inputs.groups.flatMap((group, g) => group.buttons.map((_, b) => positionKey(g, b))).filter((key) => rects.has(key));
    const groupOf = (key: string) => key.split(':')[0];
    const pairs = keys.slice(1).map((key, i) => [keys[i], key] as const);
    const gapOf = ([a, b]: readonly [string, string]) => start(rects.get(b) as DOMRect) - end(rects.get(a) as DOMRect);
    const inner = pairs.find(([a, b]) => groupOf(a) === groupOf(b));
    const outer = pairs.find(([a, b]) => groupOf(a) !== groupOf(b));
    const style = win?.getComputedStyle(row);
    const toolbarGap = parseFloat((across ? style?.rowGap : style?.columnGap) ?? '') || 0;
    const priority = (key: string) => {
      const [g, b] = key.split(':').map(Number);
      return inputs.groups[g]?.buttons[b]?.priority ?? null;
    };
    const layout: OverflowLayout<string> = {
      stripWidth: size(row.getBoundingClientRect()),
      moreWidth: more ? size(more) : 0,
      gap: inner ? gapOf(inner) : 0,
      moreGap: toolbarGap,
      widths: new Map(keys.map((key) => [key, size(rects.get(key) as DOMRect)])),
      order: computeOverflowOrder(keys.map((key) => ({ key, priority: priority(key) })), true).map((item) => item.key),
      groups: { of: new Map(keys.map((key) => [key, groupOf(key)])), sequence: keys, gap: outer ? gapOf(outer) : toolbarGap },
    };
    const next = keys.filter((key) => computeOverflowIds(layout).has(key));
    if (sameKeys(next, state.overflow)) return;
    // The focused button moving into the menu hands the tab stop to More (D6).
    const active = state.active?.startsWith('b:') && next.includes(state.active.slice(2)) ? 'more' : state.active;
    const focusMore = active === 'more' && state.active !== 'more' && host.contains(doc.activeElement);
    api.setState({ overflow: next, active });
    if (focusMore) focusSoon(byAction('more'));
  };

  const unobserve = observeOverflow(host, {
    targets: () => [host, strip(), ...boxes(), host.querySelector(':scope > .button-bar-measure-wrapper > .button-bar-measure')],
    measure,
  });

  /* ----- roving tab stop ----- */

  const stops = () => [...host.querySelectorAll<HTMLElement>(`[${BUTTON_BAR_STOP_ATTR}]`)].filter((el) => !el.closest('[inert]'));
  const onFocusIn = (event: FocusEvent) => {
    const stop = (event.target as Element | null)?.closest?.(`[${BUTTON_BAR_STOP_ATTR}]`);
    const key = stop?.getAttribute(BUTTON_BAR_STOP_ATTR);
    if (key && key !== api.state().active) api.setState({ active: key });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (target.matches('input')) {
      onInputKey(event, target as HTMLInputElement);
      return;
    }
    const customize = api.state().mode === 'customize';
    if (customize && (event.key === 'Delete' || event.key === 'Backspace')) {
      onRemoveKey(event, target);
      return;
    }
    // A menu button (APG): ArrowDown opens on the first item, ArrowUp on the last.
    const more = target.closest<HTMLElement>(`[${BUTTON_BAR_ACTION_ATTR}="more"]`);
    if (more && !vertical() && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      open('more', more, -1, -1, event.key === 'ArrowUp' ? 'last' : 'first');
      return;
    }
    const all = stops();
    const from = all.findIndex((el) => el.contains(target));
    if (from < 0) return;
    const back = vertical() ? 'ArrowUp' : rtl() ? 'ArrowRight' : 'ArrowLeft';
    const forward = vertical() ? 'ArrowDown' : rtl() ? 'ArrowLeft' : 'ArrowRight';
    // A wrapped customize bar runs over several lines: both arrow pairs move.
    const isBack = event.key === back || (customize && (event.key === 'ArrowUp' || event.key === (rtl() ? 'ArrowRight' : 'ArrowLeft')));
    const isForward = event.key === forward || (customize && (event.key === 'ArrowDown' || event.key === (rtl() ? 'ArrowLeft' : 'ArrowRight')));
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : isBack ? from - 1 : isForward ? from + 1 : -1;
    if (to < 0 || to >= all.length || to === from) return;
    event.preventDefault();
    all[to].focus();
  };

  /** Delete or Backspace on a button or a group's name: what "Remove" and "Remove group" in its menu do (#485). */
  const onRemoveKey = (event: KeyboardEvent, target: HTMLElement) => {
    const control = target.closest<HTMLElement>(`[${BUTTON_BAR_ACTION_ATTR}="button-menu"], [${BUTTON_BAR_ACTION_ATTR}="group-menu"]`);
    // Picked up with the keyboard, the item is being moved.
    if (!control || event.shiftKey || control.closest(`[${SORTABLE_DRAGGING_ATTR}]`)) return;
    event.preventDefault();
    // Focus moves on to the next item, so a held key would empty the bar.
    if (event.repeat) return;
    const g = indexOf(control, BUTTON_BAR_GROUP_ATTR);
    if (control.getAttribute(BUTTON_BAR_ACTION_ATTR) === 'button-menu') removeButton(g, indexOf(control, BUTTON_BAR_BUTTON_ATTR));
    else askRemoveGroup(g);
  };

  /* ----- the inline editors ----- */

  /** `refocus`: a key ended it, so focus goes back to the group; a user who left for elsewhere stays there. */
  const finishRename = (input: HTMLInputElement, commit: boolean, refocus = true) => {
    const g = api.state().renaming;
    if (g === null) return;
    const group = groupAt(g);
    const label = input.value.trim();
    if (commit && !label) {
      api.setState({ renameInvalid: true });
      return;
    }
    api.setState({ renaming: null, renameInvalid: false });
    if (commit && group && label !== group.label) {
      emit({ type: 'group-rename', item: group, label });
      say(m().groupRenamed(label));
    }
    if (refocus) focusSoon(byAction('group-menu', g));
  };
  const finishAdd = (input: HTMLInputElement, commit: boolean, refocus = true) => {
    const label = input.value.trim();
    if (commit && !label) {
      api.setState({ addInvalid: true });
      return;
    }
    api.setState({ adding: false, addInvalid: false });
    if (!commit) {
      focusSoon(byAction('add-group'));
      return;
    }
    const groups = api.inputs().groups;
    emit({ type: 'group-add', label, to: { list: groups, index: groups.length } });
    say(m().groupAdded(label));
    if (refocus) focusSoon(byAction('group-menu', groups.length));
  };
  function onInputKey(event: KeyboardEvent, input: HTMLInputElement) {
    const action = input.getAttribute(BUTTON_BAR_ACTION_ATTR);
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    if (action === 'rename') finishRename(input, event.key === 'Enter');
    else if (action === 'add-group-name') finishAdd(input, event.key === 'Enter');
    else return;
    event.preventDefault();
    event.stopPropagation();
  }
  const onFocusOut = (event: FocusEvent) => {
    const input = event.target as HTMLElement;
    if (!(input instanceof HTMLInputElement) || !input.isConnected) return;
    // Leaving the editor commits a valid name and drops an empty one.
    const action = input.getAttribute(BUTTON_BAR_ACTION_ATTR);
    if (action === 'rename' && api.state().renaming !== null) {
      if (input.value.trim()) finishRename(input, true, false);
      else api.setState({ renaming: null, renameInvalid: false });
    }
    if (action === 'add-group-name' && api.state().adding) {
      if (input.value.trim()) finishAdd(input, true, false);
      else api.setState({ adding: false, addInvalid: false });
    }
  };
  /** Seed and focus an editor once it renders. */
  const editSoon = (action: string, value: string, g?: number) =>
    focusSoon(() => {
      const input = byAction(action, g)() as HTMLInputElement | null;
      if (input && !input.dataset['bbSeeded']) {
        input.value = value;
        input.dataset['bbSeeded'] = '';
        queueMicrotask(() => input.select());
      }
      return input;
    });

  /* ----- the panel: More, a button's or a group's options, the command picker ----- */

  let anchor: HTMLElement | null = null;
  let targets: Target[] = [];
  const panelId = () => host.getAttribute(BUTTON_BAR_PANEL_ATTR);
  const close = (refocus = false) => {
    presence.set(false);
    if (refocus && anchor?.isConnected) anchor.focus();
  };
  const open = (kind: ButtonBarMenuKind, from: HTMLElement, group = -1, button = -1, entry: 'first' | 'last' = 'first') => {
    if (api.state().phase !== 'closed') presence.set(false);
    anchor = from;
    targets = kind === 'button' ? buttonTargets(group) : kind === 'group' ? groupTargets() : [];
    focusEntry = entry;
    api.setState({
      menu: { kind, group, button },
      targets: targets.map((target) => ({ label: target.list.label, bar: target.bar === host ? null : (target.bar?.getAttribute('aria-label') ?? null) })),
      filter: '',
      option: 0,
    });
    presence.set(true);
  };
  let focusEntry: 'first' | 'last' = 'first';

  /** Every other group of every mounted bar sharing the key (Q10), in document order. */
  const buttonTargets = (g: number): Target[] =>
    connectedSortableLists(`${connectKey()}:buttons`)
      .filter((list) => !(list.container.closest('.button-bar') === host && indexOf(list.container, BUTTON_BAR_GROUP_ATTR) === g))
      .map((list) => ({ list, bar: list.container.closest('.button-bar') }));
  /** Every other mounted bar sharing the key: a group moves to its end. */
  const groupTargets = (): Target[] =>
    connectedSortableLists(`${connectKey()}:groups`)
      .filter((list) => list.container.closest('.button-bar') !== host)
      .map((list) => ({ list, bar: list.container.closest('.button-bar') }));

  const presence = new OverlayPresence({
    doc,
    find: () => {
      const id = panelId();
      return id ? doc.getElementById(id) : null;
    },
    setPhase: (phase) => api.setState(phaseState(phase)),
    overlay: () => ({
      inside: () => (anchor ? [anchor] : []),
      onDismiss: (reason) => close(reason === 'escape'),
    }),
    wire: (panel) => {
      const from = anchor;
      const place = () => from && placeBeside(from, panel, vertical() ? 'end' : 'bottom', 2, 8, 'start');
      place();
      const untrack = trackBeside(panel, place);
      // By role: the picker is a `.dropdown-menu` box too, but a dialog with a listbox, not a menu.
      const menu = panel.querySelector<HTMLElement>('[role="menu"]');
      const detach = menu ? attachDropdownMenu(menu) : () => undefined;
      const input = panel.querySelector<HTMLInputElement>('input');
      if (input) {
        input.value = '';
        input.focus({ preventScroll: true });
      } else if (menu) {
        const items = dropdownMenuItems(menu).filter((item) => !dropdownItemDisabled(item));
        (focusEntry === 'last' ? items[items.length - 1] : items[0])?.focus({ preventScroll: true });
      }
      const onPanelFocusOut = (event: FocusEvent) => {
        const next = event.relatedTarget as Node | null;
        if (next && !panel.contains(next) && !from?.contains(next)) close();
      };
      const onPanelClick = (event: MouseEvent) => onAction(event, panel);
      const onPanelKey = (event: KeyboardEvent) => onPickerKey(event);
      const onPanelInput = (event: Event) => {
        const target = event.target as HTMLInputElement;
        if (target.getAttribute(BUTTON_BAR_ACTION_ATTR) === 'filter') api.setState({ filter: target.value, option: 0 });
      };
      panel.addEventListener('focusout', onPanelFocusOut);
      panel.addEventListener('click', onPanelClick);
      panel.addEventListener('keydown', onPanelKey);
      panel.addEventListener('input', onPanelInput);
      return () => {
        untrack();
        detach();
        panel.removeEventListener('focusout', onPanelFocusOut);
        panel.removeEventListener('click', onPanelClick);
        panel.removeEventListener('keydown', onPanelKey);
        panel.removeEventListener('input', onPanelInput);
      };
    },
  });

  const pickerMatches = () => filterCommands(api.inputs().commands, api.state().filter);
  const addCommand = (command: ButtonBarCommand | undefined) => {
    const g = api.state().menu?.group ?? -1;
    const group = groupAt(g);
    if (!command || !group) return;
    close();
    emit({ type: 'button-add', command: command.id, to: { list: group, index: group.buttons.length } });
    say(m().added(command.label, group.label));
    focusSoon(byAction('button-menu', g, group.buttons.length));
  };
  function onPickerKey(event: KeyboardEvent) {
    const input = event.target as HTMLElement;
    if (input.getAttribute(BUTTON_BAR_ACTION_ATTR) !== 'filter') return;
    const count = pickerMatches().length;
    const option = api.state().option;
    const next = event.key === 'ArrowDown' ? Math.min(count - 1, option + 1) : event.key === 'ArrowUp' ? Math.max(0, option - 1) : null;
    if (next !== null) {
      event.preventDefault();
      api.setState({ option: next });
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      addCommand(pickerMatches()[option]);
    }
  }

  /* ----- actions (the bar and the panel) ----- */

  function onAction(event: MouseEvent, scope: HTMLElement) {
    const control = (event.target as Element | null)?.closest<HTMLElement>(`[${BUTTON_BAR_ACTION_ATTR}]`);
    if (!control || !scope.contains(control) || control.closest('[inert]')) return;
    const action = control.getAttribute(BUTTON_BAR_ACTION_ATTR);
    const g = indexOf(control, BUTTON_BAR_GROUP_ATTR);
    const b = indexOf(control, BUTTON_BAR_BUTTON_ATTR);
    const menu = api.state().menu;
    const group = groupAt(g >= 0 ? g : (menu?.group ?? -1));
    switch (action) {
      case 'command': {
        const button = group?.buttons[b];
        const command = commandOf(button);
        if (!button || !command || !group || command.disabled) return;
        api.emit('buttonClick', { command, button, group });
        // A toggle in the More menu flips and the menu stays open (Q6); anything else is a choice.
        const toggle = command.pressed === true || command.pressed === false;
        if (scope !== host && !toggle) close(true);
        return;
      }
      case 'more':
        if (api.state().phase !== 'closed' && menu?.kind === 'more') close();
        else open('more', control);
        return;
      case 'button-menu':
        open('button', control, g, b);
        return;
      case 'group-menu':
        open('group', control, g);
        return;
      case 'add-command':
        open('picker', control, g);
        return;
      case 'add-group':
        api.setState({ adding: true, addInvalid: false });
        editSoon('add-group-name', '');
        return;
      case 'reset':
        if (!api.inputs().changed) {
          reset();
          return;
        }
        api.setState({ confirmingReset: true });
        focusSoon(byAction('cancel-reset'));
        return;
      case 'confirm-reset':
        reset();
        focusSoon(byAction('reset'));
        return;
      case 'cancel-reset':
        api.setState({ confirmingReset: false });
        focusSoon(byAction('reset'));
        return;
      case 'done':
        close();
        api.setState({ mode: 'use', ...NO_EDITORS });
        // "Done" goes with the mode: focus stays in the bar, on its tab stop.
        focusSoon(() => (host.getAttribute('data-mode') === 'use' ? host.querySelector<HTMLElement>(`[${BUTTON_BAR_STOP_ATTR}][tabindex="0"]`) : null));
        return;
      case 'confirm-remove':
        removeGroup(g);
        return;
      case 'cancel-remove':
        api.setState({ confirming: null });
        focusSoon(byAction('group-menu', g));
        return;
      case 'add': {
        const option = Number(control.getAttribute('data-bb-option'));
        addCommand(pickerMatches()[option]);
        return;
      }
    }
    // The rest act on the open menu's group or button.
    if (!menu) return;
    const mg = menu.group;
    const mb = menu.button;
    const owner = groupAt(mg);
    switch (action) {
      case 'move-to': {
        const target = targets[Number(control.getAttribute('data-bb-target'))];
        const button = owner?.buttons[mb];
        const into = target?.list.list as ButtonBarGroup | undefined;
        if (!target || !button || !owner || !into) return;
        close();
        const index = into.buttons.length;
        const displayed = target.list.displayed;
        emit({ type: 'move', kind: 'button', item: button, from: { list: owner, index: mb }, to: { list: into, index } });
        const sortable = target.list.messages;
        say(sortable.moved({ item: commandOf(button)?.label ?? '', position: index + 1, count: index + 1, list: into.label, otherList: true }));
        // Focus cannot follow into a bar that is not displayed (a background tab), so it stays here.
        if (!displayed) {
          focusAfterButton(mg, mb, owner.buttons.length - 1);
          return;
        }
        const bar = target.bar;
        const tg = indexOf(target.list.container, BUTTON_BAR_GROUP_ATTR);
        focusSoon(() => bar?.querySelector<HTMLElement>(`[${BUTTON_BAR_ACTION_ATTR}="button-menu"][${BUTTON_BAR_GROUP_ATTR}="${tg}"][${BUTTON_BAR_BUTTON_ATTR}="${index}"]`) ?? null);
        return;
      }
      case 'move-group-to': {
        const target = targets[Number(control.getAttribute('data-bb-target'))];
        const into = target?.list.list as readonly ButtonBarGroup[] | undefined;
        if (!target || !owner || !into) return;
        close();
        const displayed = target.list.displayed;
        const left = api.inputs().groups.length - 1;
        emit({ type: 'move', kind: 'group', item: owner, from: { list: api.inputs().groups, index: mg }, to: { list: into, index: into.length } });
        say(target.list.messages.moved({ item: owner.label, position: into.length + 1, count: into.length + 1, list: target.list.label, otherList: true }));
        if (!displayed) {
          focusAfterGroup(mg, left);
          return;
        }
        const bar = target.bar;
        focusSoon(() => bar?.querySelector<HTMLElement>(`[${BUTTON_BAR_ACTION_ATTR}="group-menu"][${BUTTON_BAR_GROUP_ATTR}="${into.length}"]`) ?? null);
        return;
      }
      case 'pick-up':
      case 'pick-up-group': {
        close();
        const element =
          action === 'pick-up'
            ? byAction('button-menu', mg, mb)()
            : (host.querySelector<HTMLElement>(`:scope > .button-bar-strip > .button-bar-group[${BUTTON_BAR_GROUP_ATTR}="${mg}"]`) ?? null);
        const focus = action === 'pick-up' ? element : byAction('group-menu', mg)();
        const list = action === 'pick-up' ? lists.get(element?.parentElement as HTMLElement) : stripList;
        if (!element || !focus || !list) return;
        focus.focus();
        list.pickUp(element);
        return;
      }
      case 'remove-button':
        close();
        removeButton(mg, mb);
        return;
      case 'rename-group':
        close();
        api.setState({ renaming: mg, renameInvalid: false, confirming: null });
        editSoon('rename', owner?.label ?? '', mg);
        return;
      case 'remove-group':
        close();
        askRemoveGroup(mg);
        return;
    }
  }

  function reset() {
    // An open editor names a group of the bar that is going away.
    api.setState(NO_EDITORS);
    emit({ type: 'reset' });
    say(m().wasReset);
  }

  function removeButton(g: number, b: number) {
    const group = groupAt(g);
    const button = group?.buttons[b];
    if (!group || !button) return;
    emit({ type: 'button-remove', item: button, from: { list: group, index: b } });
    say(m().removed(commandOf(button)?.label ?? '', group.label));
    focusAfterButton(g, b, group.buttons.length - 1);
  }

  /** A group with buttons asks first, with focus on Cancel; an empty one goes at once. */
  function askRemoveGroup(g: number) {
    if (!groupAt(g)?.buttons.length) {
      removeGroup(g);
      return;
    }
    api.setState({ confirming: g, renaming: null });
    focusSoon(byAction('cancel-remove', g));
  }

  function removeGroup(g: number) {
    const groups = api.inputs().groups;
    const group = groups[g];
    api.setState({ confirming: null });
    if (!group) return;
    emit({ type: 'group-remove', item: group, from: { list: groups, index: g } });
    say(m().groupRemoved(group.label));
    focusAfterGroup(g, groups.length - 1);
  }

  const onClick = (event: MouseEvent) => onAction(event, host);

  /* ----- sortable lists, in customize mode ----- */

  const lists = new Map<HTMLElement, SortableList>();
  let stripList: SortableList | null = null;
  const sortableOptions = {
    orientation: () => (vertical() ? 'vertical' : 'wrap') as 'vertical' | 'wrap',
    messages: () => m().sortable,
    scope: 'button-bar',
  };
  const onMove = (kind: 'button' | 'group') => (move: SortableMove<unknown, unknown>) =>
    emit({ type: 'move', kind, item: move.item, from: move.from, to: move.to } as ButtonBarChange);
  const syncLists = () => {
    const customize = api.state().mode === 'customize' && host.isConnected;
    const row = customize ? strip() : null;
    if (stripList && stripList.container !== row) {
      stripList.destroy();
      stripList = null;
    }
    if (row && !stripList) {
      stripList = new SortableList<unknown, unknown>(row, {
        ...sortableOptions,
        list: () => api.inputs().groups,
        item: (element) => groupAt(indexOf(element, BUTTON_BAR_GROUP_ATTR)),
        connect: () => `${connectKey()}:groups`,
        label: () => host.getAttribute('aria-label'),
        itemLabel: (group) => (group as ButtonBarGroup | undefined)?.label,
        move: onMove('group'),
      });
    }
    const boxes = new Set(row ? [...row.querySelectorAll<HTMLElement>(':scope > .button-bar-group > .button-bar-buttons[data-sortable]')] : []);
    [...lists].filter(([box]) => !boxes.has(box)).map(([box, list]) => (list.destroy(), lists.delete(box)));
    [...boxes].filter((box) => !lists.has(box)).map((box) =>
      lists.set(
        box,
        new SortableList<unknown, unknown>(box, {
          ...sortableOptions,
          list: () => groupAt(indexOf(box, BUTTON_BAR_GROUP_ATTR)),
          item: (element) => groupAt(indexOf(box, BUTTON_BAR_GROUP_ATTR))?.buttons[indexOf(element, BUTTON_BAR_BUTTON_ATTR)],
          connect: () => `${connectKey()}:buttons`,
          label: () => groupAt(indexOf(box, BUTTON_BAR_GROUP_ATTR))?.label ?? null,
          itemLabel: (button) => commandOf(button as ButtonBarButton)?.label,
          ghost: buttonGhost,
          move: onMove('button'),
        }),
      ),
    );
  };
  // Lists come and go with the groups, and with the mode (the host's data-mode).
  const structure = new MutationObserver(() => syncLists());
  structure.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-mode'] });
  syncLists();
  const refresh = () => [stripList, ...lists.values()].map((list) => list?.refresh());

  host.addEventListener('click', onClick);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('focusin', onFocusIn);
  host.addEventListener('focusout', onFocusOut);
  // After the bar's own key handling, so Escape in an editor or in pick-up mode stays theirs (Q18).
  const detachHint = attachSortableHint(host, {
    node: () => host.querySelector<HTMLElement>(`:scope > .${SORTABLE_HELP_CLASS}`),
    applies: (target) => {
      const list = sortableListAround(target);
      return !!list && host.contains(list.container);
    },
    side: () => (vertical() ? 'end' : 'bottom'),
  });
  attached.set(host, { refresh, close });
  return () => {
    attached.delete(host);
    detachHint();
    unobserve();
    stopFocus();
    structure.disconnect();
    presence.dispose();
    stripList?.destroy();
    [...lists.values()].map((list) => list.destroy());
    host.removeEventListener('click', onClick);
    host.removeEventListener('keydown', onKeyDown);
    host.removeEventListener('focusin', onFocusIn);
    host.removeEventListener('focusout', onFocusOut);
  };
}

const attached = new WeakMap<HTMLElement, { refresh: () => void; close: () => void }>();

export const buttonBarCore = defineCore<ButtonBarInputs, ButtonBarState, { view: ButtonBarView }, ButtonBarEvents>({
  state: (inputs) => ({ ...INITIAL_STATE, mode: inputs.mode }),
  view: ({ inputs, state, id, hydrated, label }) => ({ view: connectButtonBar(inputs, state, id, hydrated, label) }),
  attach: attachButtonBar,
  inputsChanged: (api, prev) => {
    const inputs = api.inputs();
    const bar = attached.get(api.host);
    if (prev.mode !== inputs.mode && inputs.mode !== api.state().mode) {
      bar?.close();
      api.setState({ mode: inputs.mode, overflow: [], ...NO_EDITORS });
    }
    // A menu for a group or button that just moved would act on the wrong one.
    if (prev.groups !== inputs.groups && api.state().phase !== 'closed' && api.state().menu?.kind !== 'picker') bar?.close();
    if (prev.connect !== inputs.connect) bar?.refresh();
  },
});
