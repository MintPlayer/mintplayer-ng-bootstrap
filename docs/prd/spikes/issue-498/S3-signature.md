# S3 — Knowing the DOM shows the layout (#498)

**Question.** `fitPending` and `pushSplitSizes` find a split's node by the `data-path` of a `.dock-split` element.
When a new layout puts another split at the same path, and the dock's frame runs before the front has rendered it,
both read the old split as if it were the new one. How does the core tell, without a framework hook?

## Answer

**A signature the view writes, that the core compares (D2).** `nodeView` gives every `.dock-split` a
`data-children` attribute: `dockSplitSignature(node)`, the split's direction and, per child, the front tab and the
panes of a stack, or the direction of a nested split. It is JSON, so no pane name can fake it (a name holding `,`
or `"]` reads differently). The core compares the attribute with the signature of the node it resolved at that path:

- `fitPending`: a mismatch means "not rendered yet": the fit waits, it never measures.
- `pushSplitSizes`: a mismatch is retried like a splitter that has not attached yet; the pushed key carries the
  signature, so a split the framework re-used at the same path is pushed again.

One level is enough. A nested split has its own `.dock-split` and its own signature, and what its parent needs is
only which panel is which child. Weights are not part of it: a change of weights alone moves no element.

## Why not a framework hook

A core has no framework, and the dock must work in four. Every front renders the same bags, so an attribute the
view writes is the one signal that is true in all of them when, and only when, the DOM shows the state.

## SSR and hydration

The attribute comes from the layout alone, so the server writes the same value the client renders; hydration sees
no difference, and the first client frame finds every split matching. The Lit spec (D2) and the ng and React
e2e (`dock-late-layout.spec.ts`) cover it with a real front.

## The render wakes the wait (D3)

The MutationObserver's attribute filter gains `data-children` and `data-size`: a front that renders the new split
into the elements of the old one changes attributes only, and a stack becoming content-sized is an attribute too.
So the render that makes the DOM match schedules the frame that measures it, and the 10-frame budget only bounds
a dock that has no size (it starts again from its ResizeObserver). A new fit gets a fresh budget.
