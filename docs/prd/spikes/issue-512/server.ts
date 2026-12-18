// #512 S8, on what was built: the markup the React fronts render on a server, with the sheets a live page installs, as one
// string. probe-noscript-built.mjs opens it with JavaScript off. window.markup({ scene, box, top, items, dir }).
import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import '@mintplayer/ui-core/styles/bootstrap.css';
import { BsPriorityNav } from '@mintplayer/react-bootstrap/priority-nav';
import { BsDropdownItem, BsDropdownMenu } from '@mintplayer/react-bootstrap/dropdown';
import { BsNavbar, BsNavbarNav } from '@mintplayer/react-bootstrap/navbar';

const links = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => h(BsDropdownItem, { key: from + i }, h('a', { href: `#${from + i}` }, `Item ${from + i}`)));

const scenes: Record<string, (items: number) => ReturnType<typeof h>> = {
  // Every item leaves the strip below xxl, and the probe's screen is narrower.
  more: (items) =>
    h(BsPriorityNav, { items: Array.from({ length: items }, (_, i) => ({ key: i, label: `Item ${i}`, href: `#${i}`, hideBelow: i ? 'xxl' : null })) } as any),
  navbar: (items) =>
    h(BsNavbar, { breakpoint: 'xs', color: 'body-tertiary' } as any,
      h(BsNavbarNav, null,
        h(BsDropdownMenu, { label: 'Menu' } as any, ...links(5), h(BsDropdownMenu, { label: 'More items', key: 'sub' } as any, ...links(items, 100)), ...links(2, 200)))),
};

(window as any).markup = async ({ scene, box, top, items, dir }: { scene: string; box: string; top: number; items: number; dir: string }) => {
  const element = scenes[scene](items);
  // Live once, for the sheets; a server writes the same ones into the head.
  const live = document.body.appendChild(document.createElement('div'));
  const root = createRoot(live);
  root.render(element);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const text = (sheet: CSSStyleSheet) => [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
  const css = [...document.styleSheets, ...document.adoptedStyleSheets].map(text).join('\n');
  root.unmount();
  return `<!doctype html><html dir="${dir === 'page' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>${css}</style><style>
    body { margin: 0; height: 2000px; } .box { position: absolute; top: ${top}px; left: 100px; width: 500px; ${box} }
  </style></head><body><div class="box" ${dir === 'box' ? 'dir="rtl"' : ''}>${renderToString(element)}</div></body></html>`;
};
(window as any).loaded = true;
