# S3: classes a Bootstrap part styles, used without the part (#481)

Run 2026-12-10. Script: [`s3-owned-classes.mjs`](./s3-owned-classes.mjs), in the shape PRD D3's conformance
spec would take, and a browser check of each hit in the Angular demo.

## The audit

- **Which classes:** in each group's `.view.vue` templates, `class="…"` and the string literals of `:class`.
  In its TypeScript, only the strings inside the value of a `class:` property, found with the TypeScript
  compiler. A first, line-based version also flagged `role: 'row'`, `scope: 'col'` and `role: 'alert'` on
  the same line as a class; parsing removes those.
- **Which matter:** a class matched by a part's `PART_CLASSES` `root` or `sub` in
  `tools/scripts/lib/scope-bootstrap.mjs`, the classes Bootstrap actually styles. `OWNED_CLASSES` is too
  broad: it claims whole prefixes (`row`, `col-*`, `alert-*`) for scoping.
- **The collision:** such a class in a group whose manifest does not list that part.

## Result: 69 manifests, three hits

| Group | Class | Part | Verdict |
|---|---|---|---|
| `code-snippet` | `toast` (`code-snippet.ts:215`) | toasts | **Real.** The "Copied!" notice is a `toast`. |
| `charts/hierarchy` | `breadcrumb` (`hierarchy.ts:499`) | breadcrumb | **Real, mild.** |
| `dropdown` | `nav-link` (`dropdown.core.ts:252`) | nav | **Not a defect.** `connectDropdownDisclosure` renders only inside a navbar, and the navbar lists `nav`. The spec needs one named exemption for it. |

The file manager's crumbs are not in the list: the file manager does list `breadcrumb`. Its defect is the
other half of the same mistake (it uses Bootstrap's class names for markup that is not Bootstrap's), which
S2 covers.

## The two real hits, in the browser (Angular demo)

**The code snippet's "Copied!" notice.** It looks right on `/advanced/code-snippet`, where nothing else
installs the toasts part. On `/overlays/toast` the page renders a toast, so the part is installed at load.
After Copy, the notice computes `display: none`, 0 × 0 px, with Bootstrap's toast border and shadow: Bootstrap's
`.toast:not(.show) { display: none }` wins. The notice never shows on that page. The fix is a class of its
own (`copy-notice`, PRD D3), not listing `toasts`: the notice is not a Bootstrap toast.

**The hierarchy chart's `.breadcrumb`.** The focus path is a `<nav class="breadcrumb">`. Loaded fresh on
`/enterprise/charts`, no breadcrumb part is installed. Reached in-app after `/basic/breadcrumb`, the part is
installed and Bootstrap's `.breadcrumb` rule matches the chart's `<nav>`. The only computed difference
measured was `list-style` (`disc` → `none`), which does nothing on a `<nav>`: the chart's own sheet sets every
property that shows, and its layer beats Bootstrap's. Its items carry no `breadcrumb-item`, so no divider.
Harmless today, but any property the chart's sheet leaves unset would come from Bootstrap only after the user
visited another page. Fix: rename the class (`hierarchy-path`).

## Also seen (informational)

Several manifests list a part with no matching class in the static scan: the alert, the badge, the toast's
`transitions`, the typeahead's `forms` and `dropdown`, grid containers, the datatable's pagination. These
groups build the class at run time (a variable or a helper), so the scan cannot see it. Not a defect, but
D3's spec cannot prove the reverse direction (a listed part that is no longer used), so it does not try.

## Decides

- D3's spec: class-only parsing (templates plus `class:` values via the TypeScript compiler), matched against
  `PART_CLASSES` root and sub, with an exemption list whose entries name the group that installs the part
  (today one: the dropdown disclosure, installed by the navbar).
- The code snippet and the hierarchy chart rename their classes in M4.
