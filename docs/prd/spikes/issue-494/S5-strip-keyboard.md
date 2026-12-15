# S5 — the strip's keyboard model (#494 §5.4)

**Question.** A `toolbar` with a roving tabindex, or plain buttons in the tab order?

The plan's spike page with both models and an axe run was not built. The choice follows the APG patterns, and the
roles and states are asserted in `mp-dock-manager.aria.spec.ts`.

## Decision: the APG toolbar, with disclosure buttons in it

- **A strip** is a `toolbar` named "Auto-hidden panes, left" (and so on), `aria-orientation` vertical on the left and
  right, horizontal at the top and bottom. One Tab stop: the open tab, else the last focused one, else the first. The
  arrows along the strip, Home and End move between its tabs. A dock with four strips adds at most four Tab stops,
  where plain buttons would add one per hidden pane.
- **A tab** is a `button` with `aria-expanded`, and `aria-controls` naming the slide-out only while it is open (an
  IDREF to an element that is not rendered would point nowhere). Enter or Space opens and moves the focus into the
  slide-out; the same keys on the open tab slide it back. Shift and a click pins.
- **Before the dock is live** the strip has no role and its tabs are `disabled`: a roving tabindex holds only once
  JS runs (CLAUDE.md, no-JS tier 2).
- **The slide-out** is a `region` named by its title (`aria-labelledby`), `tabindex="-1"`, focused on open. Escape
  returns the focus to the tab. It is not a dialog and traps nothing.
- **Its resizer** is a `separator` named "Resize {title}", controlling the slide-out, oriented across its side. Its
  value is the share in percent: `aria-valuenow`, `aria-valuetext` ("22%"), and `aria-valuemin` / `aria-valuemax`
  5 and 95, the range the core clamps the share to (the first build said 0 and 100). Arrows, Shift for bigger
  steps, Home and End.

## Measured (Chromium, the ng demo)

Escape from the slide-out focused the "Properties" tab; Enter there opened it with the focus on the slide-out; Tab
from the slide-out reached "Pin Properties". The ng e2e repeats this for Draw.

## The accessibility tree, read through Chrome DevTools (no screen reader)

The owner had no time for an NVDA pass, so the tree Chromium hands to a screen reader was read instead, over the
DevTools protocol (`Accessibility.getFullAXTree` and `getPartialAXTree`), in the ng demo's CAD section:

| State | What the tree holds |
|---|---|
| At rest | `toolbar` "Auto-hidden panes, right", orientation vertical; in it `button` "Properties", expanded false, focusable. `button` "Auto-hide Draw" in Draw's caption, beside `region` "Draw". The parked Properties content: no node in the tree |
| Open | `button` "Properties", expanded true, `controls` the `region` "Properties", which is focusable and focused. `button` "Pin Properties", `button` "Close Properties". `separator` "Resize Properties": controls the region, orientation vertical, value 22, range 5 to 95. Properties' content is in the tree (8 named nodes) |
| After Escape | `button` "Properties", expanded false, no `controls`, focused |
| Server HTML (before hydration) | The strip has no role; its tab and the caption's pin button are `disabled`; no slide-out |

DevTools reports `valuetext` as empty for every separator on the page, the splitter's included, though the DOM
carries `aria-valuetext`. A probe page showed the same for a plain `role="slider"` with `aria-valuetext`: this build
of DevTools does not report the property, so the check rests on the DOM attribute and the Lit ARIA spec.

Not checked: what NVDA or JAWS actually speaks, and Firefox's tree.
