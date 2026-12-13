import type { SortableIndicator } from './hit-test';
import type { SortableRect } from './types';

/**
 * Where a dragged item will land (#483 S2): an insertion line and, for a pointer drag, a ghost that
 * follows the pointer. Both sit in one `popover="manual"` element in the top layer, so no clipping
 * ancestor, floating dock window or modal can cover them, and neither catches the pointer. The
 * consumer's nodes are never moved or transformed: they move once, when the consumer applies the
 * move. Geometry goes through custom properties the group's sheet reads.
 */
export class SortablePreview {
  readonly #doc: Document;
  readonly #scope: string;
  #root: HTMLElement | null = null;
  #line: HTMLElement | null = null;
  #ghost: HTMLElement | null = null;

  constructor(doc: Document, scope: string) {
    this.#doc = doc;
    this.#scope = scope;
  }

  #ensure(from: Element): HTMLElement {
    if (this.#root?.isConnected) return this.#root;
    const make = (className: string) => {
      const node = this.#doc.createElement('div');
      node.className = className;
      node.setAttribute('data-mps', this.#scope);
      return node;
    };
    const root = make('sortable-preview');
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('popover', 'manual');
    // The page's theme and direction, as an overlay host copies them.
    const themed = from.closest('[data-bs-theme]');
    if (themed) root.setAttribute('data-bs-theme', themed.getAttribute('data-bs-theme') ?? '');
    const dir = from.closest('[dir]')?.getAttribute('dir');
    if (dir) root.setAttribute('dir', dir);
    this.#line = make('sortable-indicator');
    this.#ghost = make('sortable-ghost');
    this.#ghost.hidden = true;
    root.append(this.#line, this.#ghost);
    this.#doc.body.append(root);
    const popover = root as HTMLElement & { showPopover?: () => void };
    try {
      popover.showPopover?.();
    } catch {
      // No top layer (an old engine, jsdom): the sheet's fixed position and z-index still apply.
    }
    this.#root = root;
    return root;
  }

  /** Draw the insertion line; null hides it (no valid place under the pointer). */
  line(from: Element, indicator: SortableIndicator | null): void {
    const root = this.#ensure(from);
    const line = this.#line as HTMLElement;
    line.hidden = !indicator;
    if (!indicator) return;
    line.setAttribute('data-axis', indicator.axis);
    root.style.setProperty('--sortable-line-x', `${indicator.x}px`);
    root.style.setProperty('--sortable-line-y', `${indicator.y}px`);
    root.style.setProperty('--sortable-line-length', `${indicator.length}px`);
  }

  /** Show the ghost in a box of the item's size, at the pointer: the item's name, or a node that fills the box. */
  ghost(from: Element, content: string | Node, size: SortableRect, at: { x: number; y: number }): void {
    const root = this.#ensure(from);
    const ghost = this.#ghost as HTMLElement;
    ghost.hidden = false;
    ghost.replaceChildren(content);
    ghost.toggleAttribute('data-filled', typeof content !== 'string');
    root.style.setProperty('--sortable-ghost-width', `${size.right - size.left}px`);
    root.style.setProperty('--sortable-ghost-height', `${size.bottom - size.top}px`);
    this.follow(at);
  }

  follow(at: { x: number; y: number }): void {
    this.#root?.style.setProperty('--sortable-ghost-x', `${at.x}px`);
    this.#root?.style.setProperty('--sortable-ghost-y', `${at.y}px`);
  }

  remove(): void {
    this.#root?.remove();
    this.#root = this.#line = this.#ghost = null;
  }
}
