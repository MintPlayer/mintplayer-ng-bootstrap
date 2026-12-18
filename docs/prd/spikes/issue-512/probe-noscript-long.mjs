// S8 (#512), more than the first round: the More panel without JavaScript at any length. A popover anchored to its nav has
// no maximum height by itself: 30 items run off the screen. Which CSS caps it at the room, on the side that has it?
//   node docs/prd/spikes/issue-512/probe-noscript-long.mjs [engines=chromium,firefox,webkit]
import { chromium, firefox, webkit } from 'playwright';

const engines = { chromium, firefox, webkit };
const WAYS = {
  // The first round's CSS.
  insets: 'top: anchor(bottom); inset-inline-end: anchor(end); position-try-fallbacks: flip-block;',
  // At its own height below, else above; else as high as the room below, when that is enough to use, else above.
  area: 'position-area: self-block-end span-self-inline-start; position-try-fallbacks: flip-block, --below, --above;',
  // The same with physical sides, which `:dir(rtl)` swaps, and one capped option that flips.
  physical: 'position-area: bottom span-left; position-try-fallbacks: flip-block, --capped, --capped flip-block; &:dir(rtl) { position-area: bottom span-right; }',
  // Built: anchored by its edges, and an area only for the capped options. Firefox puts any position-area of a right-to-left
  // box in a left-to-right page a whole panel off the screen; edges it gets right.
  built: 'top: anchor(bottom); right: anchor(right); position-try-fallbacks: flip-block, --long, --long flip-block; &:dir(rtl) { right: auto; left: anchor(left); position-try-fallbacks: flip-block, --long-rtl, --long-rtl flip-block; }',
};
const TRIES = `
  @position-try --below { position-area: self-block-end span-self-inline-start; max-height: calc(100% - 8px); min-height: 40vh; }
  @position-try --above { position-area: self-block-start span-self-inline-start; max-height: calc(100% - 8px); }
  @position-try --long { inset: auto; position-area: bottom span-left; max-height: calc(100% - 8px); min-height: 33vh; }
  @position-try --long-rtl { inset: auto; position-area: bottom span-right; max-height: calc(100% - 8px); min-height: 33vh; }
  @position-try --capped { max-height: calc(100% - 8px); min-height: 33vh; }`;
const page = (way, items, top, rtl) => `<!doctype html><html><head><style>
  * { box-sizing: border-box; } body { margin: 0; font: 16px/24px sans-serif; } a { display: block; height: 32px; }
  .box { position: absolute; left: 120px; top: ${top}px; width: 400px; height: 40px; contain: layout paint size style; overflow: hidden; }
  .nav { anchor-name: --nav; anchor-scope: --nav; display: flex; justify-content: flex-end; width: 300px; height: 40px; }
  .panel { position: fixed; position-anchor: --nav; inset: auto; margin: 0; width: 160px; border: 0; padding: 0; overflow-y: auto; ${WAYS[way]} }
  ${TRIES}
  </style></head><body><div class="box" ${rtl ? 'dir="rtl"' : ''}><div class="nav"><button popovertarget="panel">More</button>
  <div class="panel" id="panel" popover>${Array.from({ length: items }, (_, i) => `<a href="#${i}">Item ${i}</a>`).join('')}</div></div></div></body></html>`;

for (const name of (process.argv[2] ?? 'chromium,firefox,webkit').split(',')) {
  const browser = await engines[name].launch();
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 900, height: 600 } });
  for (const way of Object.keys(WAYS)) {
    for (const items of [3, 30]) {
      const cells = [];
      for (const [label, top, rtl] of [['top', 40, false], ['middle', 330, false], ['bottom', 540, false], ['rtl', 40, true], ['rtl bottom', 540, true]]) {
        const tab = await context.newPage();
        await tab.setContent(page(way, items, top, rtl));
        await tab.click('button');
        const { nav, panel } = await tab.evaluate(() => {
          const box = (selector) => (({ left, top, right, bottom }) => ({ left, top, right, bottom }))(document.querySelector(selector).getBoundingClientRect());
          return { nav: box('.nav'), panel: box('.panel') };
        });
        const onScreen = panel.top >= 0 && panel.bottom <= 600 && panel.left >= 0 && panel.right <= 900;
        const side = Math.abs(panel.top - nav.bottom) < 3 ? 'below' : Math.abs(panel.bottom - nav.top) < 3 ? 'above' : 'LOOSE';
        const aligned = Math.abs(rtl ? panel.left - nav.left : panel.right - nav.right) < 2;
        cells.push(`${label}: ${side} ${Math.round(panel.top)}-${Math.round(panel.bottom)}${onScreen ? '' : ' OFF SCREEN'}${aligned ? '' : ' NOT ALIGNED'}`);
        await tab.close();
      }
      console.log(`${name.padEnd(8)} ${way.padEnd(6)} ${String(items).padStart(2)} items  ${cells.join(' | ')}`);
    }
  }
  await browser.close();
}
