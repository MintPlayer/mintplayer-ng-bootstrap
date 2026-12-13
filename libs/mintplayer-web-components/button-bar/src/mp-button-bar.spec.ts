import { afterEach, describe, expect, it, vi } from 'vitest';
import { svg } from 'lit';
import './generated';
import type { MpButtonBar } from './generated';
import type { ButtonBarCommand } from '@mintplayer/ui-core/button-bar';

/**
 * The generated Lit front of the button bar, for what needs a rendered template (#485): the icon a
 * front draws in the drag ghost, and the text beside a command in the "Add a command" picker. The
 * core's own spec covers commands, keys and focus. jsdom has no layout, so these specs check what
 * the ghost holds; whether it fits is the e2e's to check.
 */
const COMMANDS = [
  { id: 'copy', label: 'Copy', icon: 'copy', note: 'In Draw' },
  { id: 'paste', label: 'Paste', icon: 'paste' },
] as ButtonBarCommand[];

let bar: MpButtonBar;

async function settle(): Promise<void> {
  await bar.updateComplete;
  await new Promise((resolve) => setTimeout(resolve, 0));
  await bar.updateComplete;
}

async function mount(): Promise<void> {
  bar = document.createElement('mp-button-bar') as MpButtonBar;
  bar.setAttribute('aria-label', 'Tools');
  Object.assign(bar, {
    commands: COMMANDS,
    groups: [{ label: 'Edit', buttons: [{ command: 'copy' }, { command: 'paste' }] }],
    mode: 'customize',
    display: 'icon',
    iconTemplateRenderer: ({ command }: { command: ButtonBarCommand }) => svg`<svg class="probe-icon" id="icon-${command.id}"></svg>`,
  });
  document.body.append(bar);
  await settle();
}

afterEach(() => {
  bar?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('mp-button-bar: the drag ghost (#485)', () => {
  const pointer = (type: string, target: EventTarget, x: number, y: number) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 }));

  it('shows what the button shows: its icon', async () => {
    document.elementFromPoint = () => bar;
    await mount();
    const button = bar.querySelector<HTMLElement>('[data-bb-action="button-menu"]')!;
    pointer('pointerdown', button, 10, 10);
    pointer('pointermove', document, 60, 60);
    const ghost = document.querySelector<HTMLElement>('.sortable-ghost')!;
    expect(ghost.hidden).toBe(false);
    expect(ghost.querySelector('.probe-icon')).not.toBeNull();
    expect(ghost.textContent?.trim()).toBe('');
    // A copy of the button must not answer to its id, its name in the bar or the drag's marker.
    expect(ghost.querySelector('[id], [data-sortable-item], [data-sortable-dragging], [data-bb-action]')).toBeNull();
    expect(document.querySelectorAll('#icon-copy')).toHaveLength(1);
    pointer('pointerup', document, 60, 60);
  });
});

describe('mp-button-bar: the catalog (#485)', () => {
  it("shows a command's note beside its label, as part of the option's name", async () => {
    await mount();
    bar.querySelector<HTMLElement>('[data-bb-action="add-command"]')!.click();
    await settle();
    const options = [...document.querySelectorAll('[role="option"]')];
    const name = (option: Element) => {
      const copy = option.cloneNode(true) as Element;
      [...copy.querySelectorAll('[aria-hidden="true"]')].map((hidden) => hidden.remove());
      return copy.textContent!.replace(/\s+/g, ' ').trim();
    };
    expect(options.map(name)).toEqual(['Copy In Draw', 'Paste']);
  });
});
