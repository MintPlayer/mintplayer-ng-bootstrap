import type { DockToolbarRow, DockToolbarTrays, DockTraySide, DockTraySlot } from '../dock-layout';

/**
 * Toolbar trays (#474 D10): the toolbars along each edge of the dock, in rows
 * from the outer edge inwards. A row holds toolbars in order and nothing else
 * (no offsets, Q2). Every operation here returns new trays and leaves its
 * input alone; an emptied row or side disappears.
 */

export const DOCK_TRAY_SIDES: readonly DockTraySide[] = ['top', 'bottom', 'left', 'right'];

const rowsOf = (trays: DockToolbarTrays | undefined, side: DockTraySide): DockToolbarRow[] => trays?.[side] ?? [];

/** Every toolbar in the trays, side by side, row by row. */
export function trayPanes(trays: DockToolbarTrays | undefined): string[] {
  return DOCK_TRAY_SIDES.flatMap((side) => rowsOf(trays, side).flatMap((row) => row.panes));
}

export function findInTrays(trays: DockToolbarTrays | undefined, pane: string): DockTraySlot | null {
  for (const side of DOCK_TRAY_SIDES) {
    const rows = rowsOf(trays, side);
    for (let row = 0; row < rows.length; row += 1) {
      const index = rows[row].panes.indexOf(pane);
      if (index !== -1) return { side, row, index };
    }
  }
  return null;
}

/** A copy without empty rows and sides; undefined when nothing is left. */
export function cleanTrays(trays: DockToolbarTrays | undefined): DockToolbarTrays | undefined {
  const result: DockToolbarTrays = {};
  DOCK_TRAY_SIDES.forEach((side) => {
    const rows = rowsOf(trays, side)
      .map((row) => ({ panes: [...new Set(row.panes)] }))
      .filter((row) => row.panes.length > 0);
    if (rows.length > 0) result[side] = rows;
  });
  return Object.keys(result).length > 0 ? result : undefined;
}

export function removeFromTrays(trays: DockToolbarTrays | undefined, pane: string): DockToolbarTrays {
  const result: DockToolbarTrays = {};
  DOCK_TRAY_SIDES.forEach((side) => {
    if (!trays?.[side]) return;
    result[side] = rowsOf(trays, side).map((row) => ({ panes: row.panes.filter((p) => p !== pane) }));
  });
  return cleanTrays(result) ?? {};
}

/**
 * `pane` at `slot`: in row `slot.row` at `slot.index` (clamped to the row),
 * or, with `newRow`, alone in a new row inserted at `slot.row` (0 is the
 * outermost). A row past the last one is a new row at the inside.
 */
export function insertIntoTrays(trays: DockToolbarTrays | undefined, pane: string, slot: DockTraySlot, newRow = false): DockToolbarTrays {
  const base = removeFromTrays(trays, pane);
  const rows = rowsOf(base, slot.side).map((row) => ({ panes: [...row.panes] }));
  const at = Math.max(0, Math.min(slot.row, rows.length));
  if (newRow || at >= rows.length) {
    rows.splice(at, 0, { panes: [pane] });
  } else {
    const panes = rows[at].panes;
    panes.splice(Math.max(0, Math.min(slot.index, panes.length)), 0, pane);
  }
  return { ...base, [slot.side]: rows };
}

/**
 * A pointer drop (#474 D10). `drop` was measured with the toolbar still in
 * its tray, so a row it leaves empty is accounted for: the rows after it move
 * up one, and a drop back into that row puts it back alone.
 */
export function dropIntoTrays(trays: DockToolbarTrays | undefined, pane: string, drop: DockTrayDrop): DockToolbarTrays {
  const from = findInTrays(trays, pane);
  const alone = !!from && from.side === drop.side && rowsOf(trays, from.side)[from.row].panes.length === 1;
  if (!from || !alone) return insertIntoTrays(trays, pane, drop, drop.newRow);
  if (!drop.newRow && drop.row === from.row) return insertIntoTrays(trays, pane, { ...drop, index: 0 }, true);
  return insertIntoTrays(trays, pane, { ...drop, row: drop.row > from.row ? drop.row - 1 : drop.row }, drop.newRow);
}

/** T, B, L or R in toolbar move mode (#474 D11): the end of that tray's innermost row. */
export function moveToolbarToSide(trays: DockToolbarTrays | undefined, pane: string, side: DockTraySide): DockToolbarTrays {
  const rows = rowsOf(removeFromTrays(trays, pane), side);
  return insertIntoTrays(trays, pane, { side, row: Math.max(0, rows.length - 1), index: Number.MAX_SAFE_INTEGER });
}

/**
 * Move a toolbar with an arrow key (#474 D11): the arrows along its tray move
 * it within its row, the two across move it to the neighbouring row, or to a
 * new row beyond the last one when it does not stand alone. Null when nothing
 * moves.
 */
export function moveToolbarByKey(trays: DockToolbarTrays | undefined, pane: string, key: string): DockToolbarTrays | null {
  const slot = findInTrays(trays, pane);
  if (!slot) return null;
  const horizontal = slot.side === 'top' || slot.side === 'bottom';
  const along: Record<string, number> = horizontal ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 };
  // Rows count from the outer edge inwards: the key towards the dock's middle is +1.
  const across: Record<DockTraySide, Record<string, number>> = {
    top: { ArrowUp: -1, ArrowDown: 1 },
    bottom: { ArrowDown: -1, ArrowUp: 1 },
    left: { ArrowLeft: -1, ArrowRight: 1 },
    right: { ArrowRight: -1, ArrowLeft: 1 },
  };
  const rows = rowsOf(trays, slot.side);
  const row = rows[slot.row].panes;
  if (key in along) {
    const index = slot.index + along[key];
    if (index < 0 || index >= row.length) return null;
    return insertIntoTrays(trays, pane, { ...slot, index });
  }
  const delta = across[slot.side][key];
  if (delta === undefined) return null;
  const target = slot.row + delta;
  if (target >= 0 && target < rows.length) {
    // Removing a toolbar that stood alone drops its row, which shifts the rows after it.
    const shifted = row.length === 1 && target > slot.row ? target - 1 : target;
    return insertIntoTrays(trays, pane, { side: slot.side, row: shifted, index: slot.index });
  }
  if (row.length === 1) return null;
  return insertIntoTrays(trays, pane, { side: slot.side, row: target < 0 ? 0 : rows.length, index: 0 }, true);
}

/* ----- hit-testing a toolbar drag ----- */

export interface DockEdges {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A tray as rendered: its box, and each row's box with its toolbars (the dragged one left out). */
export interface DockTrayGeometry {
  readonly side: DockTraySide;
  readonly rect: DockEdges;
  readonly rows: readonly { readonly rect: DockEdges; readonly toolbars: readonly { readonly pane: string; readonly rect: DockEdges }[] }[];
}

export interface DockTrayDrop extends DockTraySlot {
  /** A new row at `row`, rather than a slot in an existing one. */
  readonly newRow: boolean;
}

const within = (r: DockEdges, x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

/**
 * Where a toolbar dropped at (x, y) lands (#474 S3), or null to float it:
 * - inside a row: the slot between the toolbars there, by their centres;
 * - in a band of `band` px just inside a tray (towards the docked area): a new
 *   innermost row;
 * - for an empty tray, a band of `band` px along the dock's own edge.
 */
export function trayDropAt(trays: readonly DockTrayGeometry[], dock: DockEdges, x: number, y: number, band = 24): DockTrayDrop | null {
  for (const tray of trays) {
    const horizontal = tray.side === 'top' || tray.side === 'bottom';
    for (let row = 0; row < tray.rows.length; row += 1) {
      const r = tray.rows[row];
      if (!within(r.rect, x, y)) continue;
      const along = horizontal ? x : y;
      const index = r.toolbars.filter((t) => (horizontal ? (t.rect.left + t.rect.right) / 2 : (t.rect.top + t.rect.bottom) / 2) < along).length;
      return { side: tray.side, row, index, newRow: false };
    }
    if (tray.rows.length > 0) {
      const inner: DockEdges =
        tray.side === 'top'
          ? { ...tray.rect, top: tray.rect.bottom, bottom: tray.rect.bottom + band }
          : tray.side === 'bottom'
            ? { ...tray.rect, top: tray.rect.top - band, bottom: tray.rect.top }
            : tray.side === 'left'
              ? { ...tray.rect, left: tray.rect.right, right: tray.rect.right + band }
              : { ...tray.rect, left: tray.rect.left - band, right: tray.rect.left };
      if (within(inner, x, y)) return { side: tray.side, row: tray.rows.length, index: 0, newRow: true };
    }
  }
  for (const tray of trays) {
    if (tray.rows.length > 0) continue;
    const edge: DockEdges =
      tray.side === 'top'
        ? { ...dock, bottom: dock.top + band }
        : tray.side === 'bottom'
          ? { ...dock, top: dock.bottom - band }
          : tray.side === 'left'
            ? { ...dock, right: dock.left + band }
            : { ...dock, left: dock.right - band };
    if (within(edge, x, y)) return { side: tray.side, row: 0, index: 0, newRow: true };
  }
  return null;
}
