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
- **Its resizer** is a `separator` named "Resize {title}" with `aria-valuenow` (the share, in percent): arrows, Shift
  for bigger steps, Home and End.

## Measured (Chromium, the ng demo)

Escape from the slide-out focused the "Properties" tab; Enter there opened it with the focus on the slide-out; Tab
from the slide-out reached "Pin Properties". The ng e2e repeats this for Draw.

## For the owner

An NVDA pass in Firefox (names, `aria-expanded`, the toolbar's label, what Escape reads out) is not done.
