# `@mintplayer/ui-core/dock`

The dock manager's framework-neutral core (`dockCore`, `connectDock`), its layout model and the pure
functions over it. The fronts are generated from it: `bs-dock-manager` (Angular), `BsDockManager`
(React, Vue) and `mp-dock-manager` (Lit). Every front's `dock` entry re-exports the functions and types
below, so an app imports them from its own front.

## Layout and pane options

`layout` is two-way and holds only what the user arranges: the docked tree, the floating windows, the
toolbar trays, the auto-hidden panes and the anchors of closed panes. It round-trips as JSON. Everything a pane *is* comes from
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
| `size` | a share | where the pane starts along the split it joins: `'auto'` (its content's extent) or pixels |
| `minWidth`, `maxWidth`, `minHeight`, `maxHeight` | `minPaneSize`, none | bounds in pixels, wherever the pane is docked |
| `canAutoHide` | `true` for a tool | `false` keeps a tool pinned: its caption has no pin button (below) |
| `maximizable` | `true` | `false` keeps the pane's stack or window from filling the dock (below) |
| `maximizeButton` | `false` | `true` puts a maximise button in the pane's caption or at the end of its tabs |

The dock's `minPaneSize` input (default 48) is the floor every pane keeps.

**Every docked pane resizes** (#493). A `size` is where a pane starts: the dock fits it once, when the pane docks
into a split (dragged, moved by keyboard, or along an edge) or when a split in a layout from the app has no
`sizes`, and then keeps a weight like any other. That also holds for a layout that replaces another: the pane gets its
own content's size, whatever stood there before, also in a split inside another (#511). The user drags its divider from there, and a change in the
dock's size is shared in proportion. To pin an extent, give the pane the same minimum and maximum
(`minWidth: 240, maxWidth: 240`). A stored layout holds weights only, so a split with `sizes` is never refitted.

**A layout may arrive late** (#498). An app that knows its layout only once the dock is on screen (a phone puts
the tool windows below the drawing) gives it whenever it likes: a split without `sizes` is fitted once the front
has rendered it, in every framework, however late it comes. The dock never invents weights for such a split: its
state, `captureLayout()`, the `layoutChange` it reports and the helpers (`showDockPane`, `openDockPane`,
`closeDockPane`, `reconcileDockLayout`, the auto-hide functions) hand it back without `sizes` until the fit has
written real ones. Weights the app writes itself are its choice and are kept: to have a split fitted, leave its
`sizes` out (or drop them when you rebuild it).

**Weighted documents beside fitted tools** (#504). A split's `sizes` hold a weight for every child or for none, so
to have documents share the room by weights while the tools beside them are fitted, nest the documents:
`vertical(vertical[2, 1](drawing, sketch), tools)` with no `sizes` on the outer split. The dock merges a child
split into a parent that runs the same way only when both have `sizes`, so this nest stays as it is until the
tools are fitted, and is then merged without moving anything. Until then the dock treats it as the flat split it is
on screen: a tool's auto-hide side and the place a closed pane comes back to are those of the flat form. Dragging
the outer divider of a nest moves the nested split as one.

Bounds carry up the tree: a column of panes is as narrow as its widest pane's `minWidth` allows, and a row
of them is at least as wide as their minimums together. Where a minimum and a maximum disagree, the minimum
wins.

**A pane's content scrolls** when its pane is smaller than the content: the pane host has `overflow: auto`, so
a column of stacked palettes keeps every tool reachable. Content that scrolls itself (a list, a tree) or fills
its pane (a canvas) never overflows the host and shows no second scrollbar. A toolbar's content still clips.

## Kinds

- **Document:** a tab in a tab strip above the panel, with a × beside it. `closable: false` leaves the × out, and
  the user cannot close the pane in any other way.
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

## Auto-hide

A tool stack docked beside the documents can be auto-hidden, as in Visual Studio (#494). The pin button in
its caption sends the whole stack to a strip along its side of the docked area, a tab per pane. A tab slides
its pane out over the documents; it slides back when the focus leaves it, on a press outside it, or on
<kbd>Escape</kbd>. The slide-out's pin button, or <kbd>Shift</kbd> and a click on the tab, puts the stack back
where it stood.

- **Only a stack in an outer zone hides.** The side is decided from the layout, never measured: find the
  lowest split above the stack that holds a document. The stack's branch of it must hold no document and be
  its first or last child, and the side is that split's direction and the branch's place. A layout without
  documents uses the root split. A pane with no `kind` is a document, so give your palettes `kind: 'tool'`.
- **The layout keeps it** in `autoHidden`: a group per hidden stack, with its `side`, its `panes`, the
  `activePane`, the anchors it stood at (`at`), and its `share` of the docked area across that side. Start a
  pane hidden by writing a group yourself; `at: []` pins it back along its side.

  ```ts
  autoHidden: [{ side: 'right', panes: ['properties'], at: [], share: 0.22 }],
  ```

- **Pure functions**, like opening and closing:

  ```ts
  autoHideDockPane(layout, 'draw', panes);   // the stack holding Draw goes to its strip
  pinDockPane(layout, 'draw', panes);        // and back where it stood, or along its side
  autoHideAllDockPanes(layout, panes);       // every stack that may hide
  isDockPaneAutoHidden(layout, 'draw');
  ```

  `showDockPane` on an auto-hidden pane slides it out and leaves it hidden; `openDockPane` and
  `dockOpenPanes` count it as open. A pane closed from a slide-out reopens on its strip.
- **`autoHideOutsidePress`** (`'through'` by default): a press outside an open slide-out slides it back and
  still reaches what it landed on, so the first click in a drawing both closes the palette and starts the
  line. `'consume'` stops that press, its mouse events and its click.
- **The slide-out** takes the group's `share` of the docked area (a quarter by default), within the panes'
  bounds. Its inner edge resizes it by pointer and by the arrow keys, and writes `share` back. It shows the
  active pane only; the strip's tabs switch panes. Its title is a label, not a move handle: pin a pane to move
  it. Overlays that a pane opens into a body host (a dropdown, a tooltip) count as inside it.
- **Accessibility.** A strip is a `toolbar` named "Auto-hidden panes, left" with one Tab stop; the arrows
  move along it. A tab is a disclosure button: `aria-expanded`, and `aria-controls` naming the slide-out while
  it is open. Opening moves the focus into the slide-out, a `region` named by its pane's title; it is not a
  dialog and traps nothing. Escape returns the focus to the tab. Its resizer is a `separator` ("Resize
  Properties") whose value is the share in percent, from 5 to 95. The pin buttons are named for what a press
  does ("Auto-hide Draw", "Pin Draw"), with no pressed state. Before the dock is live, the strips render with
  their tabs disabled and no role.

## Maximise and restore

A docked stack or a floating window can fill the dock for a while, and come back exactly as it was (#507).

- **What fills what.** A docked stack fills the docked area beside the auto-hide strips, and the rest of the tree
  is hidden. One docked stack at a time is maximised: maximising another moves it there. A floating window fills
  the docked area, strips included, but never the toolbar trays. Each window maximises on its own, and the
  topmost maximised window covers the docked area and every window below it. A toolbar, a stack that is the whole
  tree, and a stack or window holding a pane with `maximizable: false` do not maximise.
- **How.** A double-click on a tab, a tool caption's title or a window's caption; Shift+Alt+Enter with the
  focus anywhere in the pane; the pane menu; and, where the app sets `maximizeButton: true` on the front pane, a
  button in the tool caption, at the end of a document stack's tabs or in the window's caption. The same gesture
  restores. Dragging a maximised window's caption restores it under the pointer, at the same place across its
  caption, and the drag goes on.
- **The layout keeps it.** A docked maximise is `maximized: '<pane>'`, naming a pane in the stack; a window's is
  `maximized: true` on that window. Nothing else changes: the tree, its weights and the window's `bounds` are what
  it restores to. An app can start maximised by writing either, or use the pure functions:

  ```ts
  maximizeDockPane(layout, 'draw', panes);   // the stack or window holding Draw
  restoreDockPane(layout, 'draw', panes);
  restoreDockLayout(layout, panes);          // everything
  isDockPaneMaximized(layout, 'draw');
  dockMaximizedPane(layout);                 // the docked one, or null
  ```

- **What restores it.**
  - Closing one tab of a maximised stack keeps the maximise on the tab that comes forward. Closing its last pane,
    auto-hiding it or moving every pane out of it ends it.
  - A drag or a move that takes a pane out of the maximised stack restores it; a reorder of its tabs does not.
    Move mode (M) on a maximised stack or window restores it first.
  - A drop or a keyboard move that docks into the tree restores what would hide it. A drop in the middle of the
    maximised stack joins it and keeps the maximise.
  - `showDockPane`, `openDockPane`, Back and Forward restore what covers the pane they bring forward: the
    docked maximise for a pane docked elsewhere, and every maximised window for a docked or auto-hidden pane. A
    floating pane's window is raised above a maximised one instead.
  - A slide-out opens over a maximised stack, and a maximised window covers the strips.
- **What is hidden is out of both trees.** The rest of the tree is `visibility: hidden` under a maximised stack,
  and what a maximised window covers is `inert`. Focus in a part that gets hidden moves into what now fills the
  dock. The dividers and the intersection handles are gone while something is maximised, and drops reach only
  what can be seen.
- **The pane menu.** A right-click on a tab, a tool caption's title or a window's caption, or Shift+F10 or the
  ContextMenu key on a tab or caption, opens a menu of what the pane allows: Maximize or Restore, Move, Float,
  Auto-hide and Close. A touch long press stays a drag. It is a `menu` named by the pane's title; the arrows, Home
  and End move through its items, Enter or Space runs one, Escape and Tab close it and return the focus.
- **Accessibility.** The maximise buttons are named for what a press does ("Maximize Draw", "Restore Draw"), with
  no pressed state, and are disabled until the dock is live. Each maximise and restore is announced ("Draw
  maximized.", "Draw restored."); all of these words are `labels`.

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

### What the user closes, and where they are

The user closes a pane with its ×, with <kbd>Delete</kbd> on its tab, or with a middle click on the tab. The
tab they used before it comes forward, with the focus. The layout keeps that order per stack, in `recent`; a
stack you build yourself may leave it out, and then the neighbour comes forward.

- **`panesClosed`** comes first, with every pane one close removed.
- **`paneActivated`** follows with the pane that came forward. It also fires for a press on a tab or on a
  caption, <kbd>Enter</kbd> or <kbd>Space</kbd> there, and Back and Forward. It may name a pane that was in
  front already: the user pressed its caption. Two panes side by side both stay in front, so nothing comes
  forward when one of them closes: listen to `panesClosed` as well.

### Back and Forward

The dock remembers the panes the user was in, over all its stacks: the last 50, until the page is left. It
draws no buttons and takes no keys for it. Add your own:

```html
<button type="button" [attr.aria-disabled]="!history().back" (click)="dock.goBack()">Back</button>
<bs-dock-manager #dock [(layout)]="layout" [panes]="panes" (historyChange)="history.set($event)">
```

- **`historyChange`** `{ back, forward }` says which way leads somewhere; both start out false. Use
  `aria-disabled` rather than `disabled`, which would drop the focus when the last step is taken.
- **In React,** which has no methods, call `dockGoBack(ref.current)` and `dockGoForward(ref.current)` with the
  dock's element. They work in every front.
- A `layout` you write counts as a step when it brings exactly one pane forward, as `showDockPane` does. One that
  changes more, such as a reset, does not.
- A pane that is closed is skipped, not reopened.

### Bring a pane to the front

```ts
layout = showDockPane(layout, 'properties', panes);
```

`openDockPane` leaves an open pane alone. `showDockPane` (#483) also opens a closed pane the same
way, but when the pane is already open it makes it the active tab of its stack, and if it floats it
raises its window above the others. An auto-hidden pane slides out and stays hidden: the result carries a
one-time `reveal`, which the dock reads and leaves out of the layout it writes back. A toolbar in a tray
stays where it is. Focus is yours to move: the
helper is pure, and only the app knows which control inside the pane should get it. The one exception is the
slide-out: the dock moves the focus into it, as it would slide back at the next focus change otherwise.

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

**A window without a width or a height** has no size until the dock has measured it, so its
`left` and `top` say where it wants to stand. They may lie so far out that only an edge would show. The dock
draws the window inside itself, and writes nothing back. Your app need not correct them.

### Toolbars that do not fit

A toolbar shrinks with its row. Its content gets the toolbar's real size: a `bs-button-bar` in it moves
what does not fit into its own "More" menu, and so does a `bs-priority-nav`, whose panel opens over the dock (#512).
Anything else is clipped. The slot's `overflowing` is still true while the content is wider than the toolbar.

## Keyboard

- **Delete on a tab:** closes its pane. From the active tab, Tab goes to its ×. An app with its own Delete
  shortcut listens on `document` in the capture phase and calls `preventDefault()`: the dock then closes
  nothing. A listener in the bubble phase hears the key too late.
- **M on a tab, or Enter / Space / M on a tool caption's title:** pane move mode. T / R / B / L dock
  beside the current stack, Shift+T / R / B / L along the dock's outer edge, F floats, the arrows cycle
  every drop target a pointer has (the middle, to join as a tab, and the four sides of every other stack, docked
  ones first, then those of the floating windows; then Float), Enter commits, Escape cancels.
- **Enter / Space / M on a toolbar's thumb:** toolbar move mode. T / B / L / R move it to that tray, the
  arrows move it along its row or to the next row, F floats it, Enter finishes, Escape puts it back.
- Splitter dividers, intersection handles and floating-window resizers take the arrow keys (Shift for
  the fine step).
- **On a strip of auto-hidden panes:** the arrows along it (up and down on a side strip), Home and End move
  between its tabs; Enter or Space slides the pane out and moves the focus in, and again slides it back.
  In the slide-out, Escape slides it back to its tab, and its resizer takes the arrows (Shift for bigger
  steps), Home and End.
- **Shift+Alt+Enter anywhere in a pane:** maximises or restores its stack or window. The dock hears it in the
  bubble phase, so pane content that handles the chord and calls `preventDefault()` keeps it. Not in move mode.
- **Shift+F10 or the ContextMenu key on a tab or caption:** the pane menu (above).

## Dragging something else onto a tab

A drag of `@mintplayer/ui-core/sortable`, such as a button bar's button, that rests on a background tab for half a
second brings that pane forward, so it can be dropped in there (#485). The pane stays in front when the drag is
cancelled. Nothing has to be set up.

## Caveats

- **An auto-sized floating window is sized from its content** (`width: max-content`). Content that
  sizes itself from its container (`container-type: inline-size`, percentages, `100%` widths) has no
  intrinsic width to offer and collapses: give it a width of its own, or a pixel `bounds.width`
  (`contain-intrinsic-inline-size` also works).
- **It grows up to the dock's size, and its content scrolls past that** (#492): the pane is the window's height,
  so a list longer than the dock scrolls inside the window instead of being cut off.
- **Only a window whose root is one stack sizes itself.** A splitter shares out the space it measures, so a window
  that holds a split always has a size (#492). A move that splits a window sized by its content (M then B on one of
  its tabs, say) grows it by the stack it split, as a pane from elsewhere does, and writes that size into its
  `bounds` (at least 160 × 120). A layout that gives a split window no `width` or `height` gets 160 × 120 for each
  stack along that axis: two stacks one above the other are 160 × 240.
- **The `left` and `top` of such a window are where it wants to stand.** The dock measures it and draws it inside, also
  when `reconcileDockLayout` put it near the edge of a smaller viewport, where it cannot know the width. The layout
  keeps the wish. An app need not clamp it.
- **`overflowing` can oscillate** if a toolbar's content shrinks itself when it turns true (hiding
  labels, say) so far that it no longer overflows. Change the look, not the size, on overflow.
- **A toolbar's content no longer scrolls** (#483). Content wider than its toolbar is clipped: give it
  a way to fit, such as the button bar's "More" menu.
