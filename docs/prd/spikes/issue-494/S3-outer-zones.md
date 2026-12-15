# S3 — outer zones and their sides (#494 D3)

**Question.** Which stacks may auto-hide, and to which side, for every layout shape?

Nothing is measured: `dockAutoHideSide` (`core/auto-hide.ts`) is pure, and the table is its spec,
`core/auto-hide.spec.ts`, rather than a scratch spec.

## Decision

Find the lowest split above the stack that holds a document. The stack's branch of it must hold no document and be
its first or last child; the side is that split's direction and the branch's place (`horizontal`: first is `left`,
last is `right`; `vertical`: `top`, `bottom`). A layout without documents uses the root split. A root that is a
single stack has no side. A pane with no `kind` is a document.

`dockStackAutoHideSide` adds D15: every pane in the stack is a tool whose `canAutoHide` is not `false`.

## The table (each row is a case in `auto-hide.spec.ts`)

| Layout | Side |
|---|---|
| A palette left or right of the drawing (the shape an edge guide and a drop zone both build) | `left`, `right` |
| A palette above or below the whole layout | `top`, `bottom` |
| A column of two palettes at the left | `left` for both, the top one included |
| `[left column \| drawing over Output]` | Output: `bottom` |
| Two drawings side by side, Properties right of one of them | `right` (accepted in the PRD's §8) |
| A palette between two documents, or tabbed among them | `null` |
| No documents at all | the root split decides |
| A root that is one stack | `null` |
| A pane with no `kind` | a document: its stack has no side |
| A stack holding a pane that may not auto-hide, or a document | `null` |
