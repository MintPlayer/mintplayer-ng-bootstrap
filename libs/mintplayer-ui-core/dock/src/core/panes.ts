import type {
  DockLayoutNode,
  DockLayoutSnapshot,
  DockPaneKind,
  DockPaneOptions,
  DockPanesOptions,
  DockStackNode,
  DockTraySide,
} from '../dock-layout';
import { forEachStack } from './layout-tree';

/**
 * The per-pane options (#474 D5): read with their defaults, and what the
 * dock derives from them (a stack's look, a pane's orientation). Pure, so the
 * server renders exactly what the client hydrates.
 */

export type DockOrientation = 'horizontal' | 'vertical';

const NO_OPTIONS: DockPaneOptions = {};

export function dockPaneOptions(panes: DockPanesOptions | null | undefined, pane: string): DockPaneOptions {
  return panes?.[pane] ?? NO_OPTIONS;
}

export function dockPaneKind(panes: DockPanesOptions | null | undefined, pane: string): DockPaneKind {
  return dockPaneOptions(panes, pane).kind ?? 'document';
}

/** The pane's caption, or its name. */
export function dockPaneTitle(panes: DockPanesOptions | null | undefined, pane: string): string {
  return dockPaneOptions(panes, pane).title ?? pane;
}

/** `closable`, `movable` and `floatable` default to true. */
export function dockPaneAllows(
  panes: DockPanesOptions | null | undefined,
  pane: string,
  flag: 'closable' | 'movable' | 'floatable',
): boolean {
  return dockPaneOptions(panes, pane)[flag] !== false;
}

/** A pane that may take the dock's room (#507 D5): any but a toolbar, unless `maximizable` is `false`. */
export function dockPaneCanMaximize(panes: DockPanesOptions | null | undefined, pane: string): boolean {
  return dockPaneKind(panes, pane) !== 'toolbar' && dockPaneOptions(panes, pane).maximizable !== false;
}

/** #474 D6: a stack has the tool look when every pane in it is a tool. */
export function isToolStack(stack: DockStackNode, panes: DockPanesOptions | null | undefined): boolean {
  return stack.panes.length > 0 && stack.panes.every((pane) => dockPaneKind(panes, pane) === 'tool');
}

/** The orientation of the toolbars in a tray: along the edge it sits on. */
export function trayOrientation(side: DockTraySide): DockOrientation {
  return side === 'left' || side === 'right' ? 'vertical' : 'horizontal';
}

/**
 * How a pane's content should lay out (#474 D18):
 * - a toolbar along its tray, and horizontally when floating;
 * - a tool pane in the docked tree across the split it shares with the nearest
 *   document stack (left or right of the documents: vertical; above or below:
 *   horizontal);
 * - everything else horizontally.
 */
export function paneOrientation(layout: DockLayoutSnapshot, panes: DockPanesOptions | null | undefined, pane: string): DockOrientation {
  const side = (Object.keys(layout.toolbars ?? {}) as DockTraySide[]).find((s) =>
    (layout.toolbars?.[s] ?? []).some((row) => row.panes.includes(pane)),
  );
  if (side) return trayOrientation(side);
  if (dockPaneKind(panes, pane) === 'document') return 'horizontal';
  const stacks: { stack: DockStackNode; path: number[] }[] = [];
  forEachStack(layout.root, (stack, path) => stacks.push({ stack, path }));
  const own = stacks.find((s) => s.stack.panes.includes(pane));
  if (!own) return 'horizontal';
  const isDocument = (s: DockStackNode) => s.panes.some((p) => dockPaneKind(panes, p) === 'document');
  if (isDocument(own.stack)) return 'horizontal';
  const common = (a: number[], b: number[]) => {
    let n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n += 1;
    return n;
  };
  const nearest = stacks
    .filter((s) => isDocument(s.stack))
    .reduce<number>((best, s) => Math.max(best, common(own.path, s.path)), -1);
  if (nearest < 0) return 'horizontal';
  const split = nodeAt(layout.root, own.path.slice(0, nearest));
  return split?.kind === 'split' && split.direction === 'horizontal' ? 'vertical' : 'horizontal';
}

function nodeAt(root: DockLayoutNode | null, path: number[]): DockLayoutNode | null {
  return path.reduce<DockLayoutNode | null>((node, index) => (node?.kind === 'split' ? (node.children[index] ?? null) : null), root);
}
