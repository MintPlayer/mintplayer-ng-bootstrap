# S5: what a press on a caption sends (#486)

Run 2026-12-12 in Chromium with the real Lit front (`harness.mjs`, scene `#captions`): two lone tool panes, the second
with `movable: false`.

| Action on the caption's title | `click` event | `paneActivated` |
|---|---|---|
| A click, pane may move | yes, on `.dock-caption__title` | no |
| A click, pane with `movable: false` | **none**: the title is a `disabled` button | no |
| Enter or Space | none: move mode takes the key | no |
| A drag that tears the window off | none | no |

- So `click` already tells a press from a drag. No new threshold code is needed.
- For a pane that may not move, the title has to stop being `disabled`. Mercator's workaround, a `click` listener on the
  dock, misses that pane too.

**Not measured yet (plan, S5b):**
- the title of a floating tool window, whose press starts the window drag at once;
- Firefox, where a Space key prevented on `keydown` may still click on `keyup`.
