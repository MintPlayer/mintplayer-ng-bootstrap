# S2 — What the dock decides from a layout's shape, for a nest and for its flat form (#504, PRD Q2)

**Question (Q2).** D1 keeps a nest whenever one of its splits has no weights, and nothing in the dock made one
before. So which decisions depend on the shape? Which of those give a nest a different answer than its flat form?
And should the outer divider of a nest move the whole group, or only its neighbour?

Probe: `node docs/prd/spikes/issue-504/run.mjs docs/prd/spikes/issue-504/shape.ts`. It runs the raw functions on
trees nobody has normalized, because a helper normalizes on intake, and before D1 that flattens the nest. Three
nests were probed: `v(v[1,1](doc, sketch), toolB)`, `v(v[1,1](doc, toolA), toolB)` and `v(doc, v[1,1](toolA,
toolB))`.

## Results (before the fix)

| function | nest vs flat | user-visible |
|---|---|---|
| `dockAutoHideSide` (`core/auto-hide.ts:53`) | **differs.** A tool in the middle of the flat form (`toolA` in both of the last two nests) gets `bottom` nested, and no side flat | yes: the auto-hide pin is offered, and the tool hides to a side it doesn't stand on |
| `dockPaneAnchors` (`core/closing.ts:55`) | **differs.** Nested, a stack's neighbours are its own split's children, so `toolB` below the nest is remembered as "below doc" (the nest's first pane). Flat, it is "below sketch" | yes: closed and reopened, `toolB` comes back *between* doc and sketch |
| `dockNodeBesideAncestor` (`core/layout-tree.ts:194`) | **differs.** It climbs to the highest ancestor whose parent runs along the axis, so "below doc" lands below the whole nest | yes: a reopened or pinned pane lands after the nest, not next to its reference |
| `dockNodeBeside` (`:121`) | same order. It splices into the nest, next to its target; only the newcomer's share is relative to the nest | no |
| `dockNodeAtEdge` (`:163`) | same order: the root's start or end | no |
| `sideShare` (`core/auto-hide.ts:80`) | same: the product along the path is the flat share | no |
| `inSplitAlong` (`core/auto-hide.ts:125`), `growForMerge` (`dock.core.ts:2477`), `weightsFromPixels` (:1255) | do not depend on the shape | no |
| `dockSplitSignature` (`core/constraints.ts:140`), paths | each split has its own `data-children` and `data-path` | no |
| the divider drag, the keyboard resize, the corner and intersection resize | per split: the outer divider of a nest moves the nest as one, in proportion; flat, it moves only its neighbour | see below |

## Answer

**D2 covers three functions:** `dockAutoHideSide`, `dockPaneAnchors` and `dockNodeBesideAncestor`. They read a
same-direction chain as one split through two helpers in `core/layout-tree.ts`:
- `flatSplitOf(root, split)` returns the outermost split of the chain;
- `flatSplitChildren(split)` returns its flat children, each with its share of the whole.

`dockNodeBesideAncestor` does not move its anchor up onto a nest, so the pane docks next to its reference, inside
the nest. Anchors take a stack's neighbours, and its share, from the flat form.

**Q2: the divider stays per split.** Making the outer divider of a nest move only its neighbour would mean one
splitter driving another's panels. And a nest rarely lasts long enough for a user to drag it. D3 merges it as soon
as both splits have weights: the fit commit writes them, and so does the end of any drag. What lasts is a nest
the app gave without weights and without a sized stack. There, the outer divider moves the group as one, as the
app nested it.
