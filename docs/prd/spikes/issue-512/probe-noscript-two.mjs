// S8 (#512): two navs on one page share an anchor name. Does each panel open at its own nav, with JavaScript off?
//   node docs/prd/spikes/issue-512/probe-noscript-two.mjs
import { chromium, firefox, webkit } from 'playwright';

const nav = (n) => `<div class="box" id="box${n}"><div class="nav" id="nav${n}">
  <button id="toggle${n}" popovertarget="panel${n}">More</button>
  <div class="panel" id="panel${n}" popover><a href="#${n}">One</a></div></div></div>`;
const page = (scope, dir) => `<!doctype html><html dir="${dir}"><meta charset="utf-8"><style>
  body { margin: 0; height: 100vh; }
  .box { position: absolute; left: 120px; width: 400px; height: 40px; contain: layout paint size style; overflow: hidden; }
  #box1 { top: 60px; } #box2 { top: 300px; }
  .nav { anchor-name: --nav; ${scope ? 'anchor-scope: --nav;' : ''} display: flex; justify-content: flex-end; width: 300px; height: 40px; }
  .panel { position: fixed; position-anchor: --nav; inset: auto; margin: 0; box-sizing: border-box; width: 160px;
    top: anchor(bottom); inset-inline-end: anchor(end); position-try-fallbacks: flip-block; }
</style>${nav(1)}${nav(2)}`;
const measure = (n) => {
  const panel = document.getElementById(`panel${n}`).getBoundingClientRect();
  const own = document.getElementById(`nav${n}`).getBoundingClientRect();
  const rtl = document.documentElement.dir === 'rtl';
  return { gap: Math.round(panel.top - own.bottom), end: Math.round(rtl ? own.left - panel.left : panel.right - own.right) };
};

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  const tab = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1000, height: 600 } })).newPage();
  let html = '';
  await tab.route('http://spike.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
  for (const scope of [false, true])
    for (const dir of ['ltr', 'rtl']) {
      html = page(scope, dir);
      const cells = [];
      for (const n of [1, 2]) {
        await tab.goto(`http://spike.test/${scope}-${dir}-${n}`);
        await tab.click(`#toggle${n}`);
        const m = await tab.evaluate(measure, n);
        cells.push(`nav ${n}: gap ${m.gap} end ${m.end}`);
      }
      console.log(`${engine.name().padEnd(8)} ${scope ? 'anchor-scope' : 'no scope    '} ${dir} ${cells.join(' | ')}`);
    }
  await browser.close();
}
