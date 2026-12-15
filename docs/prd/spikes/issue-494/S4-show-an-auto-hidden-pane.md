# S4 — `showDockPane` on an auto-hidden pane (#494 D14)

**Question.** The layout carries no visual state and React exposes no methods. How does the core learn that
`showDockPane` asked it to slide a pane out?

## Decision: option 1, a one-time `reveal`

- `showDockPane` on an auto-hidden pane returns the layout with `reveal: '<pane>'`, and the pane as its group's
  active pane. It stays in its group.
- The dock reads `reveal` when it adopts a layout (the `layout` input, and once at attach) and slides that pane out,
  with the focus in it. **`reveal` is never written back:** `toDockSnapshot` and clone carry it, `normalize` drops
  it, and the layout the dock emits comes from its own normalized state. A consumer that writes back what it got
  therefore cannot open the slide-out a second time.
- A `reveal` that arrives in a layout that is otherwise the same as the dock's still opens the slide-out (`adopt`
  commits once for it).
- The dock ignores `reveal` during a drag, a resize or a move mode, and for a pane that is not auto-hidden.

Option 2 (a layout that moves a pane to the front of its group means "open it") was not tried: it reads intent into
an ordinary change, and an app that restores a saved layout would open slide-outs by accident. Option 3, the
fallback (pin the pane), was not needed.

## Covered by

- `core/auto-hide.spec.ts`: "showDockPane keeps the pane auto-hidden, makes it active and asks for it to slide out
  once" (`reveal` set; a clone then normalize drops it).
- The Lit spec `mp-dock-manager.spec.ts`: "slides a pane out when the app shows it, and leaves it hidden; the model
  gets no reveal back".
- The ng e2e `dock-auto-hide.spec.ts`: "Show Properties slides it out and leaves it on its strip".

React was not probed by hand. Its front writes back through the same `layoutChange`, which carries no `reveal`.
