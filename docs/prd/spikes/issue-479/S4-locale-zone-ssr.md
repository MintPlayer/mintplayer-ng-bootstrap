# S4: locale and time zone over SSR (D4, Q6)

Measured 2026-12-10:
- Node 24.15 defaults, with `TZ=UTC` (honoured on Windows);
- the ng demo (production serve with SSR, Node in this machine's nl-BE / Europe/Brussels), opened in
  Chromium as nl-BE / Brussels and as en-US / New York, with a MutationObserver from before hydration;
- React 19.2.8 and Vue 3.5.41 in jsdom: a row server-rendered with "4/5/2026", hydrated with "5/3/2026".

## Results

- **Node takes its locale from the OS** (`nl-BE` here; a Linux container usually gives `en-US`) and its zone from
  `TZ`. The same instant, `2026-05-04T22:30Z`, is "5/4/2026, 10:30 PM" in UTC and "5/5/2026, 12:30 AM" in
  Brussels: a different day.
- **The ng demo shows both bugs of item 4 today.** The server renders Documents' date as `4/5/2026`
  (nl-BE). An en-US browser in New York ends at `5/3/2026`: another format, and a day early (the
  date-only value parsed as UTC midnight).

| Front | On a text mismatch while hydrating |
|---|---|
| Angular | Patches the text in place. Rows kept, **nothing logged**. The user sees the server's date, then the client's. |
| React | **"Hydration failed because the server rendered text didn't match the client"** (recoverable error). The tree is regenerated on the client, so the row node is replaced. |
| Vue (dev) | "Hydration text content mismatch" with both texts, then patches in place |
| Vue (prod) | "Hydration completed but contains mismatches." (console error), then patches in place |
| Lit | No SSR, nothing to mismatch |

## What it settles

- **Q6: `locale: null` means `'en'`, not the runtime's default.** A runtime default differs between
  server and browser in the common case. React then discards the server render of the whole component,
  and Vue logs an error in production. A fixed default renders the same text on both sides. A consumer
  who wants the user's locale passes it, and with SSR must pass the same value on both sides.
- **`timeZone: null` stays "the runtime's zone", and the README says: with SSR, set it.** No fixed
  default is right for date-time values: 'UTC' would show every user the wrong hour. D4 keeps date-only
  values safe without it, because they format in UTC. Only date-times depend on it.
- **D4's date-only rule is confirmed as needed:** the New York case shows the day shift on the live demo.
- The README's SSR note: "Pass `locale` and `timeZone` to the server render and the client alike (for
  example from the user's profile or a cookie). Otherwise React regenerates the file manager on the
  client and Vue logs a hydration mismatch."
- The shared e2e suite pins both through the demo's inputs (`nl-BE`, `Europe/Brussels`). Playwright's own
  `locale: 'en-US'` therefore no longer decides what the list shows.
