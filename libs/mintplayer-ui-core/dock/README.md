# `@mintplayer/ui-core/dock`

The dock manager's framework-neutral core (`dockCore`, `connectDock`), its layout model and the pure
functions over it. The fronts are generated from it: `bs-dock-manager` (Angular), `BsDockManager`
(React, Vue) and `mp-dock-manager` (Lit). Every front's `dock` entry re-exports the functions and types
below, so an app imports them from its own front.

## Layout and pane options

`layout` is two-way and holds only what the user arranges: the docked tree, the floating windows, the
toolbar trays and the anchors of closed panes. It round-trips as JSON. Everything a pane *is* comes from
code through the `panes` input and is never stored:

```ts
const panes: DockPanesOptions = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  draw: { title: 'Draw', kind: 'tool', size: 'auto' },
  standard: { title: 'Standard', kind: 'toolbar' },
};

const layout: DockLayoutInput = {
  root: { kind: 'split', direction: 'horizontal', children: [
    { kind: 'stack', panes: ['draw'] },
    { kind: 'stack', panes: ['drawing'] },
  ] },
  floating: [{ bounds: { left: 420, top: 64 }, root: { kind: 'stack', panes: ['modify'] } }],
  toolbars: { top: [{ panes: ['standard'] }] },
};
```

| Option | Default | Meaning |
|-|-|-|
| `title` | the pane name | tab, caption, toolbar and announcement text |
| `kind` | `'document'` | `'document'`, `'tool'` or `'toolbar'` (below) |
| `closable`, `movable`, `floatable` | `true` | gate the ×, every drag source and move mode, and tear-off |
| `chrome` | — | `'none'`: a lone pane renders with no caption, tabs or × |
| `size` | flexible | `'auto'` (its content's extent) or pixels: locks the pane's extent across its split |
| `minSize`, `maxSize` | `minPaneSize` | bounds on that extent |

The dock's `minPaneSize` input (default 48) is the floor every flexible pane keeps.

## Kinds

- **Document:** a tab in a tab strip above the panel.
- **Tool:** a caption bar on top with the title (a button that arms move mode or tears off by drag) and
  a × for the active pane; at two or more panes small tabs sit below the panel. One pane is a `region`
  named by its title. A floating window whose root is one tool stack shows a single caption.
- **Toolbar:** lives in a tray along one of the dock's four edges, in rows, or in a floating toolbar
  window. A full row shrinks its last toolbar first; that toolbar's content scrolls along the row and
  the slot's `overflowing` turns true. The tray's height never changes on its own. A toolbar is moved
  by its thumb (a `<button>`). While it is dragged it docks live in the tray slot under the pointer, so
  the tray opens up to show the drop, and it floats anywhere else. A floating toolbar window has no
  minimum size beyond its toolbar's, resizes in width only, and docks back on a double-click on its
  caption.

A consumer element marked `data-dock-drag-handle` inside a pane drags that pane (pointer) or arms move
mode (M).

## The pane slot

Each pane is rendered by name through one slot, with
`{ pane, kind, floating, active, orientation, overflowing }`. `orientation` is `'vertical'` for a pane
beside the docked area or in a side tray, and `'horizontal'` above or below it, in a top or bottom tray,
or floating: lay a palette out in a column or a row from it.

## Open and close by name

```ts
isDockPaneOpen(layout, 'draw');            // shown anywhere: docked, floating or in a tray
dockOpenPanes(layout);                     // every pane the layout shows
closeDockPane(layout, 'draw', panes);      // records where it stood
openDockPane(layout, 'draw', panes);       // puts it back there (or the first anchor that still holds)
```

They are pure: write the result back into `layout`. They work the same in every front and on the
server, which is why they are functions rather than component methods (the React front has no
imperative handle). Every user close records its anchors through the same helper and fires
`panesClosed` with the pane names.

### Bring a pane to the front

```ts
layout = showDockPane(layout, 'properties', panes);
```

`openDockPane` leaves an open pane alone. `showDockPane` (#483) also opens a closed pane the same
way, but when the pane is already open it makes it the active tab of its stack, and if it floats it
raises its window above the others. A toolbar in a tray stays where it is. Focus is yours to move: the
helper is pure, and only the app knows which control inside the pane should get it.

Each raise writes `max + 2` into the window's `zIndex`, and a saved layout keeps that number. Once one
passes 500 the layout renumbers every window `10 + 2 × rank`, keeping their order, so after a long
session a window never covers Bootstrap's dropdowns (1000) or the page's overlays (1050 up).

### Restore a saved layout

```ts
const { layout, dropped, added } = reconcileDockLayout(saved, {
  panes: ['explorer', 'properties', 'output', 'draw'], // the panes the app has now
  place: (pane) => (pane === 'output' ? { kind: 'beside', pane: 'explorer', zone: 'bottom', share: 0.3 } : 'closed'),
  paneOptions: panes,                                  // kinds and closable flags
  viewport: { width: host.clientWidth, height: host.clientHeight }, // optional
});
```

A layout saved by an older version of the app still names panes that are gone, and does not know the
ones added since. `reconcileDockLayout` drops the panes the app no longer has (and the stacks, splits,
windows and tray rows that leaves empty), keeps the first place of a pane saved twice, and puts every
pane it did not know where `place` says: `'closed'` (the default) or one or more anchors, the first
that holds winning. A pane with `closable: false` is opened even if the layout had it closed. With a
`viewport`, floating windows are moved and shrunk to stay inside it. Anything that is not a layout
reads as an empty one, so a corrupt value in storage still gives a working dock.

### Toolbars that do not fit

A toolbar shrinks with its row. Its content gets the toolbar's real size: a `bs-button-bar` in it moves
what does not fit into its own "More" menu, and anything else is clipped. The slot's `overflowing` is
still true while the content is wider than the toolbar.

## Keyboard

- **M on a tab, or Enter / Space / M on a tool caption's title:** pane move mode. T / R / B / L dock
  beside the current stack, Shift+T / R / B / L along the dock's outer edge, F floats, the arrows cycle
  every drop target, Enter commits, Escape cancels.
- **Enter / Space / M on a toolbar's thumb:** toolbar move mode. T / B / L / R move it to that tray, the
  arrows move it along its row or to the next row, F floats it, Enter finishes, Escape puts it back.
- Splitter dividers, intersection handles and floating-window resizers take the arrow keys (Shift for
  the fine step).

## Caveats

- **An auto-sized floating window is sized from its content** (`width: max-content`). Content that
  sizes itself from its container (`container-type: inline-size`, percentages, `100%` widths) has no
  intrinsic width to offer and collapses: give it a width of its own, or a pixel `bounds.width`
  (`contain-intrinsic-inline-size` also works).
- **`overflowing` can oscillate** if a toolbar's content shrinks itself when it turns true (hiding
  labels, say) so far that it no longer overflows. Change the look, not the size, on overflow.
- **A toolbar's content no longer scrolls** (#483). Content wider than its toolbar is clipped: give it
  a way to fit, such as the button bar's "More" menu.
