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

## S5b: a floating window's title, and Space

Run 2026-12-12, scene `#floating` and `#captions`, `probe-titles.js` in headless Chromium, Firefox and WebKit. The three
give the same answers.

| Action | `click` event |
|---|---|
| A press on a floating title | on `.dock-floating__chrome`, not on the title: the window drag has captured the pointer |
| **A drag of the window** | **the same one.** The click alone doesn't tell a press from a drag |
| A press on the title of a window that may not move | none: the title is `disabled` |
| Space or Enter on a docked caption | none, in Firefox too. A prevented `keydown` doesn't click on `keyup` |

So the dock listens for the click on the chrome, and skips it when the window moved.
