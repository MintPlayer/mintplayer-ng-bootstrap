import type { CoreBag } from '@mintplayer/ui-core/component';
import { rovingTarget } from '@mintplayer/ui-core/roving';
import type { FlowCommand } from './commands';
import type { FlowMessages } from './messages';

/** The menu of the surface and of the outline. A command with `items` replaces what the menu shows. */
export interface FlowMenuState {
  /** Changes with every page, so that the core knows which one the front rendered. */
  readonly serial: number;
  readonly title: string;
  readonly items: readonly FlowCommand[];
  /** Px within the component's root. */
  readonly x: number;
  readonly y: number;
  /** Width and height of a block, instead of items. */
  readonly size: { readonly block: string; readonly width: number; readonly height: number } | null;
}

export interface FlowMenuView {
  /** The partial's root, which takes no style of its own. */
  readonly holder: CoreBag;
  readonly bag: CoreBag;
  readonly style: Record<string, string>;
  readonly items: readonly { readonly key: string; readonly bag: CoreBag; readonly text: string; readonly keys: string; readonly keysBag: CoreBag }[];
  readonly size: {
    readonly bag: CoreBag;
    readonly fields: readonly { readonly key: string; readonly label: CoreBag; readonly text: string; readonly input: CoreBag; readonly value: string }[];
    readonly done: CoreBag;
    readonly doneText: string;
  } | null;
}

export function menuView(menu: FlowMenuState, id: string, m: FlowMessages): FlowMenuView {
  const { size } = menu;
  const field = (name: 'width' | 'height', value: number) => ({
    key: name,
    label: { class: 'flow-menu-label', for: `${id}-${name}` },
    text: m[name],
    input: { id: `${id}-${name}`, class: 'form-control form-control-sm', type: 'number', min: 24, max: 4000, step: 1, 'data-flow-size': name },
    value: String(value),
  });
  return {
    holder: { class: 'flow-menu-holder' },
    bag: {
      class: size ? 'dropdown-menu show flow-menu flow-menu-form' : 'dropdown-menu show flow-menu',
      role: size ? 'dialog' : 'menu',
      'aria-label': menu.title,
      'data-flow-menu': menu.serial,
      tabindex: -1,
    },
    style: { left: `${menu.x}px`, top: `${menu.y}px` },
    items: size
      ? []
      : menu.items.map((item, i) => ({
          key: item.id,
          bag: {
            type: 'button',
            class: `dropdown-item flow-menu-item${item.danger ? ' text-danger' : ''}${item.checked ? ' active' : ''}`,
            role: item.checked === undefined ? 'menuitem' : 'menuitemradio',
            'aria-checked': item.checked === undefined ? null : String(item.checked),
            'aria-haspopup': item.items || item.ask === 'size' ? (item.items ? 'menu' : 'dialog') : null,
            'aria-disabled': item.disabled ? 'true' : null,
            'data-flow-item': i,
            tabindex: -1,
          },
          text: item.label,
          keys: item.items ? '›' : (item.keys ?? ''),
          // The keys are in the instructions; read after each item they would only be in the way.
          keysBag: { class: 'flow-menu-keys', 'aria-hidden': 'true' },
        })),
    size: size && {
      bag: { class: 'flow-menu-size' },
      fields: [field('width', size.width), field('height', size.height)],
      done: { type: 'button', class: 'btn btn-sm btn-primary', 'data-flow-size-done': '' },
      doneText: m.done,
    },
  };
}

export interface FlowMenuHost {
  readonly host: HTMLElement;
  readonly signal: AbortSignal;
  menu(): FlowMenuState | null;
  setMenu(menu: FlowMenuState | null): void;
  /** A command that the menu can't do by itself. */
  ask(command: FlowCommand): void;
  resize(block: string, width: number, height: number): void;
  /** Puts the focus back where the menu was opened. */
  restore(): void;
}

let serial = 0;

/** The menu's behaviour, by delegation on the component's root. Call `settle` after a render. */
export class FlowMenus {
  readonly #on: FlowMenuHost;
  /** The page that has its place and the focus. */
  #settled = 0;

  constructor(on: FlowMenuHost) {
    this.#on = on;
    const { host, signal } = on;
    const options = { signal };
    host.addEventListener('click', (event) => this.#click(event), options);
    host.addEventListener('keydown', (event) => this.#keydown(event), { ...options, capture: true });
    // A press elsewhere closes it, and does what it does there.
    host.ownerDocument.addEventListener('pointerdown', (event) => {
      if (on.menu() && !this.#element()?.contains(event.target as Node)) this.close(false);
    }, { ...options, capture: true });
    host.addEventListener('focusout', (event) => {
      const next = event.relatedTarget as Node | null;
      if (on.menu() && next && this.#element()?.contains(event.target as Node) && !this.#element()?.contains(next)) this.close(false);
    }, options);
  }

  #element(): HTMLElement | null {
    return this.#on.host.querySelector<HTMLElement>('.flow-menu');
  }

  /** `at`: client px. */
  open(title: string, items: readonly FlowCommand[], at: { x: number; y: number }): void {
    if (!items.length) return;
    const box = this.#on.host.getBoundingClientRect();
    this.#on.setMenu({ serial: ++serial, title, items, x: Math.round(at.x - box.left), y: Math.round(at.y - box.top), size: null });
  }
  openSize(title: string, size: NonNullable<FlowMenuState['size']>, at: { x: number; y: number }): void {
    this.#on.setMenu({ serial: ++serial, title, items: [], ...at, size });
  }
  close(restore = true): void {
    if (!this.#on.menu()) return;
    this.#on.setMenu(null);
    if (restore) this.#on.restore();
  }

  /** Gives a page that was just rendered its place and the focus. */
  settle(): void {
    const menu = this.#on.menu();
    if (!menu || menu.serial === this.#settled) return;
    const el = this.#element();
    if (el?.getAttribute('data-flow-menu') !== String(menu.serial)) return;
    this.#settled = menu.serial;
    // Within the window: moved back by what sticks out. `translate` isn't bound, so a render leaves it.
    el.style.translate = '0px 0px';
    const box = el.getBoundingClientRect();
    const view = el.ownerDocument.defaultView!;
    const back = (end: number, start: number, room: number) => -Math.max(0, Math.min(end - room + 8, start - 8));
    el.style.translate = `${back(box.right, box.left, view.innerWidth)}px ${back(box.bottom, box.top, view.innerHeight)}px`;
    const field = el.querySelector<HTMLInputElement>('input');
    (field ?? el.querySelector<HTMLElement>('.flow-menu-item[aria-checked="true"]') ?? this.#items(el)[0] ?? el).focus({ preventScroll: true });
    field?.select();
  }

  #items(el: HTMLElement): HTMLElement[] {
    return [...el.querySelectorAll<HTMLElement>('.flow-menu-item')];
  }

  #choose(command: FlowCommand): void {
    const menu = this.#on.menu();
    if (!menu || command.disabled) return;
    if (command.items) {
      this.#on.setMenu({ ...menu, serial: ++serial, title: command.label, items: command.items });
      return;
    }
    if (command.ask === 'size') return this.#on.ask(command);
    this.close();
    if (command.ask) this.#on.ask(command);
    else command.run?.();
  }

  #click(event: MouseEvent): void {
    const menu = this.#on.menu();
    const target = event.target as Element;
    if (!menu || !target.closest('.flow-menu')) return;
    event.stopPropagation();
    const item = target.closest('[data-flow-item]');
    if (item) this.#choose(menu.items[Number(item.getAttribute('data-flow-item'))]);
    else if (target.closest('[data-flow-size-done]')) this.#resize();
  }

  #resize(): void {
    const size = this.#on.menu()?.size;
    const el = this.#element();
    if (!size || !el) return;
    const read = (name: 'width' | 'height') => {
      const value = Number(el.querySelector<HTMLInputElement>(`[data-flow-size="${name}"]`)?.value);
      return Number.isFinite(value) && value > 0 ? value : size[name];
    };
    const [width, height] = [read('width'), read('height')];
    this.close();
    this.#on.resize(size.block, width, height);
  }

  #keydown(event: KeyboardEvent): void {
    const el = this.#on.menu() ? this.#element() : null;
    if (!el?.contains(event.target as Node)) return;
    // Nothing typed in the menu is a key of the chart.
    event.stopPropagation();
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      return this.close();
    }
    if (this.#on.menu()?.size) {
      if (event.key === 'Enter') {
        event.preventDefault();
        this.#resize();
      }
      return;
    }
    const items = this.#items(el);
    const from = items.indexOf(el.ownerDocument.activeElement as HTMLElement);
    const next = rovingTarget(event.key, { count: items.length, from: Math.max(from, 0), wrap: true }, event);
    if (next !== null) {
      event.preventDefault();
      items[next].focus();
      return;
    }
    if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const letter = event.key.toLowerCase();
      const after = [...items.slice(from + 1), ...items.slice(0, from + 1)];
      after.find((i) => i.textContent?.trim().toLowerCase().startsWith(letter))?.focus();
      event.preventDefault();
    }
  }
}
