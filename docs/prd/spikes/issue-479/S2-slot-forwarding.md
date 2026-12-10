# S2: forwarding the consumer's cell template (D6)

Measured 2026-12-10 with a throwaway prototype, since reverted:
- in `file-manager.view.vue`, `defineSlots<{ cellTemplate?: (props: { node; column; text }) => unknown }>()`;
- inside the datatable's `<template #cell>`, `<slot v-else-if="view.rows[rowIndex] && $slots.cellTemplate && column.name === 'type'" name="cellTemplate" :node=… :column=… :text=…>`.

## Results

- **The compiler takes it as is** (`nx run mintplayer-ui-core:compile-components`, exit 0). The generated
  fronts forward the slot lexically:

| Front | Generated |
|---|---|
| Angular | `[bsFileManagerCellTemplate]` directive with a typed `ngTemplateContextGuard`; inside the datatable's cell `ng-template`, `@if (slots().cellTemplate; as s) { <ng-container [ngTemplateOutlet]="s" [ngTemplateOutletContext]="{ $implicit: node, node, column, text }"> }` |
| React | `cellTemplate` prop (node or `(args) => node`), passed down as `slots.cellTemplate` and rendered with `renderSlot` inside the datatable's cell render prop |
| Vue | the `<slot>` kept verbatim inside the child's slot content (Vue resolves it against the file manager) |
| Lit | `cellTemplateRenderer` property (typed `FileManagerCellTemplateSlotArgs`), merged into `slots` |

- **Runtime, Lit (vitest, jsdom):** one badge per row with the right `node` and `text`. After a click on
  the Size header the badges follow their rows (`c, a, b`), and after a second click, descending (`b, a, c`).
- **Runtime, React (vitest, jsdom):** the same rows and the same order after the re-sort.
- Angular and Vue were compiled, not run. The shared e2e suite (the Kind badge, PRD §7) covers both in
  M9.
- Virtual-scroll recycling needs layout, which jsdom has not. The datatable keys its rows by
  `data-row-key`, and the badges above followed the key through a re-sort.

## What it settles

- **D6's slot needs no compiler change**, so there is no compiler spec to add in M3.
- **The slot argument named `node` is the `$implicit` in Angular** (`*bsFileManagerCellTemplate="let node;
  let column = column; let text = text"`). Keep `node` first in D6's argument list.
- The `v-else-if` guard has to name the column objects. The core can expose a per-row record of which
  columns are custom (`view.rows[i].custom[column.name]`), so the template keeps to data reads.

## Faster targeted runs (for M2 onwards)

`npx nx test <lib> -- <filter>` runs the whole suite, because the filter does not reach vitest. Running vitest
from the library with its own config runs one file in seconds:

```
cd libs/mintplayer-web-components && npx vitest run --config vite.config.mts file-manager/src/mp-file-manager.library.spec.ts
```
