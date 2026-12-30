# S1 — SVG partials in the compiler

2026-12-30. A test component with a partial rooted at `<g>`, called in a `v-for` inside an `<svg>`, with a `<path>` and a `<text v-if>` in it, compiled by
the real compiler into four production builds ([`fronts/`](./fronts/), [`probe-svg.mjs`](./fronts/probe-svg.mjs), Chromium).

| Front | At the first render | Created by an update |
|---|---|---|
| React, Vue | SVG, drawn | SVG, drawn |
| **Lit** | **HTML namespace, not drawn** | **the same** |
| **Angular** | **HTML namespace, not drawn** | **the same** |

No front reports an error. React and Vue take the namespace from where the element ends up. Lit and Angular fix it when the template is compiled,
and a partial is a template of its own that doesn't know it is used in an `<svg>`.

## The fix

Tried on the generated files ([`fix-svg-partials.mjs`](./fronts/fix-svg-partials.mjs)):

- **Lit:** the partial's own template, and those inside it, use `svg` and not `html`. **Works**: everything is drawn, also after an update. In
  `emit-lit.mjs`, a partial then starts with `svg: true`, as the children of an `<svg>` do already.
- **Angular:** the partial's root is `<svg:g>`. ngc then emits `ɵɵnamespaceSVG()` in the partial's template function. **Works**, also after an
  update. Only the root needs the prefix; what is inside it follows.

The compiler knows where each partial is called, so nobody has to declare it. One that is called both inside and outside an `<svg>` can't be right
in both, and must be refused.

## Not looked at

- A `ref` on an SVG element.
- Hydration. HTML from the server is parsed, and a parser gives everything in an `<svg>` the right namespace. The e2e of M6 covers it.
