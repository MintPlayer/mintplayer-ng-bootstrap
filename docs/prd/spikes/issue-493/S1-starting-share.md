# S1 — a starting share for `size` (#493 D2, D3)

**Question.** With no locks in the docked tree (D1), how does a pane with `size: 'auto'` or a pixel size get
that size when it joins a split, and keep it as a weight afterwards?

## What the code does today

- Edge docking (`dockAtEdge`, `dockNodeAtEdge`) already gives the new branch a share taken from the size of
  the thing moved: the floating window's box, the dragged stack's `sourceSize` or the moved stack's rect,
  capped at one half (`edgeShare`).
- Docking beside a stack (`dockNodeBeside`) halves the target's weight.
- A layout from the app may carry no `sizes` at all; `normalizeSizesArray` then shares evenly.
- The splitter already knows how to size a panel from its content (`size: 'auto'` → `data-size`,
  `flex: 0 0 auto`) or to fixed pixels. The dock pushes px sizes to it every layout frame
  (`pushSplitSizes`) and reads its pixels back as weights after a resize (`weightsFromPixels`).

None of the moved-size sources is the pane's content: a floating window may be wider than its palette, and a
palette changes orientation when it docks beside the drawing (`orientation` in the pane slot), so its docked
width cannot be known before it is docked.

## Decision: a transient one-frame fit

- Panes that enter a docked split through a user's dock operation (drop beside a stack, a floating stack
  docked beside one, an edge dock by drag, guide or Shift+T/R/B/L) are added to `visual.fitting`. A merge into
  a floating window is not a split entry and is left alone.
- While a stack's panes are fitting, `nodeView` gives its splitter panel the stack's starting size (all its
  panes agree on `'auto'` or px, else none). The splitter renders it content-sized or fixed for that frame, so
  it is measured where it now stands, in the orientation it now has.
- The layout frame then reads the split back: the fitted panel keeps its pixels, the others share the rest by
  the weights they had. The split's `sizes` are written, the panes leave `fitting`, and the layout is committed.
  From the next frame the stack is a weight like any other and its divider moves.
- A split that has no size yet (a hidden dock, a framework that has not rendered `data-size` yet) waits for a
  later frame; the resize observer schedules one while anything is fitting. A pane that left every split before
  its fit (closed, floated) leaves `fitting` too.
- A layout from outside (`state()`'s first value, `adopt` of a new `layout` input) fits the sized stacks of
  every split that has no valid `sizes` (`dockFitPanes`). A split with `sizes` is the user's or the app's
  choice and is never refitted, so a stored layout reopens exactly as it was saved.
- The server renders the first frame too: the sized stack is content-sized in the SSR HTML, and the client's
  first frame turns it into a weight.

No cap at one half for the fit: the minimums of the other children still apply through the splitter.

## Rejected

- **Size from the moved thing** (today's edge share) for every dock: wrong for a palette whose orientation
  flips, and for a floating window that is larger than its content.
- **Measure offscreen before docking**: the dock would need a second render tree for the pane, and the
  measurement would still be in the wrong orientation.
- **Keep `size` as a lock, add a resizable flag**: a second concept for what Visual Studio does with one; the
  owner chose "a starting size" (Q1, Q2).
