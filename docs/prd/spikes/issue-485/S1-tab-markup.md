# S1: which markup may a tab's × have? (#487)

Run 2026-12-12, `axe-tablist-probe.cjs`, axe-core 4.12.1 in jsdom, all rules except colour contrast.
Run it with `node docs/prd/spikes/issue-485/axe-tablist-probe.cjs`.

| Variant | axe |
|---|---|
| Today: tabs only | passes |
| A: the × as the tab's sibling, in the `tablist` (the issue's first suggestion) | **critical**, `aria-required-children`: a `button` is not allowed |
| B: as A, each pair in a `role="presentation"` wrapper | **critical**, the same: a presentational wrapper is looked through |
| C: the strip has no role; an empty `tablist` in it claims the tabs with `aria-owns`; the × is outside it | passes |
| C2: as C, each tab and its × in a plain wrapper | passes |
| D: an `aria-hidden` × as a `span` inside the tab | passes |
| E: the tab as a `div role="tab"`, with a `button` in it (the issue's second suggestion) | **serious**, `nested-interactive` |
| F: an `aria-hidden` × button beside the tab, `tabindex="-1"` | passes |

**Chosen: C2.** D and F pass, but they hide the × from every screen reader. The Delete key is then the only way to
close, and a screen reader on a touch screen has no Delete key.

**Not measured yet (plan, S1b):** what browsers and screen readers make of `aria-owns` here: "tab 1 of 3", the order
of tab and ×, and the arrow keys. axe checks the rules, not the result.
