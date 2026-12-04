import { describe, expect, it } from 'vitest';
import type { DockToolbarTrays } from '../dock-layout';
import {
  dropIntoTrays,
  findInTrays,
  insertIntoTrays,
  moveToolbarByKey,
  moveToolbarToSide,
  removeFromTrays,
  trayDropAt,
  trayPanes,
  type DockTrayGeometry,
} from './trays';

const TRAYS: DockToolbarTrays = {
  top: [{ panes: ['file', 'edit'] }, { panes: ['view'] }],
  left: [{ panes: ['tools'] }],
};

describe('tray operations (#474 D10)', () => {
  it('lists and finds toolbars', () => {
    expect(trayPanes(TRAYS)).toEqual(['file', 'edit', 'view', 'tools']);
    expect(findInTrays(TRAYS, 'view')).toEqual({ side: 'top', row: 1, index: 0 });
    expect(findInTrays(TRAYS, 'nope')).toBeNull();
  });

  it('removes a toolbar, dropping an emptied row and side', () => {
    expect(removeFromTrays(TRAYS, 'view')).toEqual({ top: [{ panes: ['file', 'edit'] }], left: [{ panes: ['tools'] }] });
    expect(removeFromTrays(TRAYS, 'tools')).toEqual({ top: TRAYS.top });
    expect(TRAYS.top).toHaveLength(2);
  });

  it('inserts into a row, at a clamped index, or as a new row', () => {
    expect(insertIntoTrays(TRAYS, 'x', { side: 'top', row: 0, index: 1 }).top?.[0].panes).toEqual(['file', 'x', 'edit']);
    expect(insertIntoTrays(TRAYS, 'x', { side: 'top', row: 0, index: 99 }).top?.[0].panes).toEqual(['file', 'edit', 'x']);
    expect(insertIntoTrays(TRAYS, 'x', { side: 'top', row: 0, index: 0 }, true).top?.map((r) => r.panes)).toEqual([['x'], ['file', 'edit'], ['view']]);
    expect(insertIntoTrays(TRAYS, 'x', { side: 'bottom', row: 3, index: 0 }).bottom).toEqual([{ panes: ['x'] }]);
  });

  it('moves a toolbar within its row and across rows with the arrows', () => {
    expect(moveToolbarByKey(TRAYS, 'file', 'ArrowRight')?.top?.[0].panes).toEqual(['edit', 'file']);
    expect(moveToolbarByKey(TRAYS, 'file', 'ArrowLeft')).toBeNull();
    // The top tray counts rows from the outside in: Down is the next row inwards.
    expect(moveToolbarByKey(TRAYS, 'edit', 'ArrowDown')?.top?.map((r) => r.panes)).toEqual([['file'], ['view', 'edit']]);
    // Up from the outer row opens a new row outside it, unless the toolbar is alone there.
    expect(moveToolbarByKey(TRAYS, 'edit', 'ArrowUp')?.top?.map((r) => r.panes)).toEqual([['edit'], ['file'], ['view']]);
    expect(moveToolbarByKey(TRAYS, 'tools', 'ArrowLeft')).toBeNull();
    expect(moveToolbarByKey(TRAYS, 'tools', 'ArrowDown')).toBeNull();
  });

  it('drops a toolbar measured in place: a row it leaves empty shifts the rows after it', () => {
    const trays: DockToolbarTrays = { top: [{ panes: ['view'] }, { panes: ['file', 'edit'] }] };
    // Row 1 as measured is row 0 once 'view' has left its row.
    expect(dropIntoTrays(trays, 'view', { side: 'top', row: 1, index: 1, newRow: false }).top?.map((r) => r.panes)).toEqual([['file', 'view', 'edit']]);
    // Back into its own row: it stays alone there.
    expect(dropIntoTrays(trays, 'view', { side: 'top', row: 0, index: 0, newRow: false })).toEqual(trays);
    // A toolbar that shares its row shifts nothing.
    expect(dropIntoTrays(trays, 'edit', { side: 'top', row: 0, index: 1, newRow: false }).top?.map((r) => r.panes)).toEqual([['view', 'edit'], ['file']]);
  });

  it('moves a toolbar to the end of a tray’s innermost row', () => {
    expect(moveToolbarToSide(TRAYS, 'file', 'top').top?.map((r) => r.panes)).toEqual([['edit'], ['view', 'file']]);
    expect(moveToolbarToSide(TRAYS, 'view', 'left').left).toEqual([{ panes: ['tools', 'view'] }]);
    expect(moveToolbarToSide(TRAYS, 'view', 'bottom').bottom).toEqual([{ panes: ['view'] }]);
  });
});

describe('trayDropAt', () => {
  const dock = { left: 0, top: 0, right: 1000, bottom: 600 };
  const top: DockTrayGeometry = {
    side: 'top',
    rect: { left: 0, top: 0, right: 1000, bottom: 40 },
    rows: [
      {
        rect: { left: 0, top: 0, right: 1000, bottom: 40 },
        toolbars: [
          { pane: 'file', rect: { left: 0, top: 0, right: 200, bottom: 40 } },
          { pane: 'edit', rect: { left: 200, top: 0, right: 400, bottom: 40 } },
        ],
      },
    ],
  };
  const empty = (side: DockTrayGeometry['side']): DockTrayGeometry => ({ side, rect: { left: 0, top: 0, right: 0, bottom: 0 }, rows: [] });
  const trays = [top, empty('bottom'), empty('left'), empty('right')];

  it('finds the slot between two toolbars, before the first and after the last', () => {
    expect(trayDropAt(trays, dock, 50, 20)).toEqual({ side: 'top', row: 0, index: 0, newRow: false });
    expect(trayDropAt(trays, dock, 250, 20)).toEqual({ side: 'top', row: 0, index: 1, newRow: false });
    expect(trayDropAt(trays, dock, 800, 20)).toEqual({ side: 'top', row: 0, index: 2, newRow: false });
  });

  it('opens a new row just inside the tray', () => {
    expect(trayDropAt(trays, dock, 500, 50)).toEqual({ side: 'top', row: 1, index: 0, newRow: true });
  });

  it('takes an empty tray from a band along the dock edge', () => {
    expect(trayDropAt(trays, dock, 500, 590)).toEqual({ side: 'bottom', row: 0, index: 0, newRow: true });
    expect(trayDropAt(trays, dock, 10, 300)).toEqual({ side: 'left', row: 0, index: 0, newRow: true });
    expect(trayDropAt(trays, dock, 500, 300)).toBeNull();
  });

  // A drag docks the toolbar live (#474): once a band has opened a row for it,
  // that row covers the band, and every drop measured there must leave it be.
  it('keeps a row a drag just opened: the drops measured over it change nothing', () => {
    const opened: DockToolbarTrays = { top: [{ panes: ['file', 'edit'] }, { panes: ['bar'] }] };
    const twoRows: DockTrayGeometry = {
      side: 'top',
      rect: { left: 0, top: 0, right: 1000, bottom: 72 },
      rows: [top.rows[0], { rect: { left: 0, top: 40, right: 1000, bottom: 72 }, toolbars: [] }],
    };
    const geometry = [twoRows, empty('bottom'), empty('left'), empty('right')];
    // Over the row it opened, and over the band past it.
    const over = trayDropAt(geometry, dock, 500, 50)!;
    const past = trayDropAt(geometry, dock, 500, 80)!;
    expect(over).toEqual({ side: 'top', row: 1, index: 0, newRow: false });
    expect(past).toEqual({ side: 'top', row: 2, index: 0, newRow: true });
    expect(dropIntoTrays(opened, 'bar', over)).toEqual(opened);
    expect(dropIntoTrays(opened, 'bar', past)).toEqual(opened);
    // Beyond the band it floats.
    expect(trayDropAt(geometry, dock, 500, 100)).toBeNull();
  });
});
