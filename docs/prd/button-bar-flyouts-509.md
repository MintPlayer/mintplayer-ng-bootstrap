# PRD — Button bar: flyouts, and groups that fold under their names (#509)

Issue: [#509](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/509) · Plan:
[button-bar-flyouts-509-plan.md](./button-bar-flyouts-509-plan.md) · Builds on
[customizable-tool-uis-483.md](./customizable-tool-uis-483.md) (the button bar and the sortable engine) and
[dock-tabs-button-bar-485.md](./dock-tabs-button-bar-485.md) · Status: **Implemented, 2026-12-18** (branch
`feat/button-bar-flyouts`). Not checked yet: a real phone and a screen reader (§6).

## 1. The problem

A tool window of a CAD program holds more commands than a user can read. Mercator's Draw window (MintPlayer.Spark) alone
has over thirty icons. Other CAD programs show the same commands behind far fewer buttons. The button bar lacks two
things for that:

- several commands behind one button, and
- a name on screen for a group in use mode, with a way to fold the group away.

Both are opt-in. A bar whose data has no `flyout` and no `folded` renders and behaves as before.

## 2. What it looks like to an app

```ts
// A flyout: several placements behind one button. The first is what a press runs.
{ command: 'line', flyout: [{ command: 'line' }, { command: 'polyline' }, { command: 'spline' }] }

// A group that folds, in a `stack` bar. The app sets `folded` in its `groupFold` handler.
{ label: 'Draw', buttons: [...], folded: false }
```

`applyButtonBarChange` gains two changes, `flyout-add` and `flyout-remove` (`{ item, from: { list: group, index } }`). In
`move`, `button-add` and `button-remove`, a `list` may now be a flyout: `ButtonBarList = ButtonBarGroup | ButtonBarButton`.
Code that reads such a `list` as a group has to narrow it first.

## 3. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | `flyout?: readonly ButtonBarButton[] \| null` on `ButtonBarButton`: the placements behind the button, default first. `command` is the first one's. | One list, so the order the user makes is the choice of default too. The reducer keeps `command` right; the bar reads the list, never `command`, on a flyout. |
| D2 (owner) | A press runs the default, always. The button never takes on the command used last. | "Left-click = the default action for that button, right-click = open a dropdown with the sub-commands". |
| D3 | The list opens with a right click (owner), a 500 ms hold by touch or pen, Down (Right in a vertical bar, Left there in RTL), Shift+F10 and the menu key. | What a pointer can do, the keyboard can. The last two send `contextmenu`, so they come with the right click. |
| D4 | A hold and the `contextmenu` a browser may send for it open the list once, in either order. The click that ends the press runs nothing, and its mouse events leave the focus in the list. A key, or a click no pointer made (`detail` 0), is always a press. | Android sends `contextmenu` on a long press, iOS does not. Where the hold's own click never comes, the next Enter must not be mistaken for it. |
| D5 | A corner mark in `currentColor`, and a last tooltip line (`messages.flyoutHint`, "Right-click for more"). | Names beside icons are not wanted (owner), so the tooltip has to say it. |
| D6 | `aria-pressed` is the default's, and `mixed` with the pressed look while only another command of the list is pressed. | The user has to see where the active tool is. |
| D7 | With one command a flyout is an ordinary button. With none it shows in customize mode only. | There is nothing to list, or nothing to press; only customize mode can fill it or take it away. |
| D8 | In More a flyout's commands stand flat among the others. | A menu in a menu is a second gesture for no gain. |
| D9 | In customize mode a flyout is a box among the group's buttons: a sortable list nested in the group's list, with the same connect key. | The engine takes the innermost list under the pointer and refuses an item in itself, so dragging, keys and "Move to…" work in and out. |
| D10 | A flyout holds no flyouts: `canDrop`, "Move to…" and the options all leave it out. | Not asked for, and a second level is a menu tree. |
| D11 | "Take the flyout apart" puts its buttons in its place, without asking. Delete on its options does the same. | Nothing is lost. |
| D12 | `folded?: boolean \| null` on a group: set, it shows the name as a button that folds the group; unset, nothing changes. Output `groupFold: { group, folded }`; the bar applies nothing. | The bar owns no state of the app (#483). |
| D13 | Only a horizontal `stack` bar folds. Any other bar, and customize mode, shows all buttons. | Only there has a group a line for its name. |
| D14 | A choice from a flyout's list closes it, also when the command is a toggle. | In More a toggle keeps the menu open (#483 Q6), for setting several. A flyout is a choice of one tool: an open list would cover the drawing the user goes on with. |
| D15 | While a flyout is what moves, every flyout's list steps aside (`disabled`): the engine passes it by. | Otherwise Alt+Page Down stops for good at the first flyout's list, which is its own (§4.1), and a drag dropped on another flyout is refused instead of landing beside it. |

## 4. What the review of the first version found

The first version came from Mercator's session and had never run. Reading it, running its specs and a look in Chromium
gave seven faults.

### 4.1 A flyout could not leave its group by keyboard

The sortable engine takes the next connected list in document order. For a flyout that is its own nested list, which
refuses it, so Alt+Page Down only ever said "refused". Page Up stopped the same way at any other flyout. D15 solves it in
the bar. It needs no change in the engine, because `disabled` lists were skipped already.

### 4.2 After such a move the focus went inside the flyout

This one was in the engine. A group whose buttons changed is a new object, so a front draws it and its lists anew, and the
engine finds the target list again by its rank among the connected lists. The moved flyout carries its own list from
before the target to after it, so the rank pointed one list too far: at the flyout's own list. The focus landed on the
first button in the flyout, and the next Alt+Page Down took that button out. `SortableList` now leaves the carried lists
out of the count. The lists inside an item always come after the start of the list that holds it, so the rest keeps its
order. The plan was to leave the engine alone; the owner allowed this change (2026-12-18).

### 4.3 The others

- A hold whose click never came swallowed the next Enter or screen-reader press (D4).
- The mouse events after a hold took the focus out of the open list (D4).
- A toggle chosen from a flyout's list left the list open (D14).
- A second right click, or a press, left the list open once the bar had redrawn the button: it compared elements. It
  compares places now.
- In a vertical bar, a flyout's box was sorted as a column but laid out as a row. It is a column now.

## 5. Alternatives rejected

- **A button that takes on the command used last** (Office, older AutoCAD). The owner chose a fixed default (D2).
- **`command` separate from the list, or an index of the default.** Two places that can disagree (D1).
- **A submenu in More** (D8).
- **The bar keeping the folded state itself.** It owns none of the app's state today (D12).
- **A ribbon.** The owner prefers the dock with good layouts.
- **Keeping the engine as it was, with flyout lists leaving the shared connect key during a move.** It hides §4.2 for
  the button bar and leaves it in place for any other nested list.

## 6. Checks

- Specs: the reducer, the ARIA contract, the core (press, right click, hold, arrow, folding, customize mode) and the
  engine's carried list.
- Browser tests: the same six in each of the three demos, on the bar named "Tools". They were not run locally before the
  pull request.
- Looked at in Chromium, in the Vue demo: dark, light, RTL and a vertical bar, with customize mode in each, and icons with
  text in use mode.
- By touch, with Chromium's touch input at 390 px: a hold opens one list and selects no text, its lift runs nothing and
  leaves the focus in the list, a tap runs the default, and a scroll that starts on a flyout scrolls.
- **Still open:** a hold on a real iPhone and Android phone, where the browser's own callout and `contextmenu` come into
  play, and NVDA on a flyout (`aria-pressed="mixed"` beside `aria-haspopup="menu"`).
