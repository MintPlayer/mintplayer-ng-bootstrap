# S5 — Anchors for closed panes (#474)

Settled by working through edit sequences against the tree code. The table becomes the spec of
`closeDockPane` / `openDockPane` (M8).

## The shape

A closed pane keeps an **ordered list** of anchors, not a single one. Reopening tries them in order and
skips any anchor whose reference pane is not open. A single anchor fails case 3 below.

```ts
type DockPaneAnchor =
  | { kind: 'stack'; with: string }                             // join the stack of this open pane
  | { kind: 'beside'; pane: string; zone: 'left' | 'right' | 'top' | 'bottom'; share?: number }
  | { kind: 'floating'; bounds: DockFloatingPaneBounds }
  | { kind: 'tray'; side: DockTraySide; row: number; index: number };
interface DockClosedPane { pane: string; at: DockPaneAnchor[] }
```

What closing writes:
- **From a docked stack:** a `stack` anchor for every other pane of the stack, in order. Then a
  `beside` anchor for the nearest neighbour subtree in the parent split: the next sibling (zone
  left/top), else the previous one (zone right/bottom). It names that neighbour's first pane and
  keeps the closed stack's share of the parent.
- **From a floating window:** `stack` anchors for its stack mates, then `floating` with the window's
  bounds.
- **From a tray:** `tray`.

**Reopening beside a pane.** The pane must still be open. The dock walks up from its stack to the
highest ancestor whose parent split runs along the zone's axis, and inserts the pane there with
`share`. That way a pane that stood left of a whole column comes back left of the column, not left
of one stack inside it. When nothing is open, the fallback is a floating window at (40, 40), with no
width or height, so it takes its content's size (D16).

## Edit sequences

| Sequence | Reopened where |
|---|---|
| Close A (stack [A, B]), reopen A | Back in B's stack |
| Close A (stack [A, B]), drag B into another stack, reopen A | Into B's new stack, since anchors follow panes, not paths |
| Close A (alone, left of column [B / C]), close B, close C, reopen A | `beside B` fails, then `beside C` (stored as a second `beside`), then the fallback: floating at (40, 40) |
| Close A (alone, left of column [B / C]), reopen A | Left of the whole column, with its old share |
| Close A from a floating window, reopen A | A new floating window at the old bounds |
| Close toolbar T from the top tray, row 0, index 1, reopen T | Top tray, row 0, index 1, or the end of the row when it is shorter |
| Close A, restore a saved layout without A in `closed`, reopen A | The fallback |
| Reopen a pane that is open | Nothing changes |

## What it settles

- **The anchor list.** Closing a lone stack writes `beside` anchors for **both** neighbours, the next
  one first, so case 3 has a second chance before the fallback.
- **Normalize** drops `closed` entries for panes that are open, and keeps one entry per pane: the
  latest.
