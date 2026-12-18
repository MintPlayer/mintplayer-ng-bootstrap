// S8 (#512): the navbar's dropdown without JavaScript, kept as a native <details> with a fixed, anchored panel.
//   node docs/prd/spikes/issue-512/probe-noscript-navbar.mjs
// Static markup that imitates the navbar (no library code), with scripts disabled. It checks what the navbar does today
// and must keep doing: a long panel is capped and scrolls, a submenu unfolds inline inside it, and focus reveals it.
import { chromium, firefox, webkit } from 'playwright';

const links = (n, from = 0) => Array.from({ length: n }, (_, i) => `<a href="#${from + i}">Item ${from + i}</a>`).join('');
const menu = `<details id="menu"><summary id="toggle">Menu</summary><div id="panel">${links(5)}
  <details id="sub"><summary id="sub-toggle">More items</summary><div id="sub-panel">${links(30, 100)}</div></details>
  ${links(3, 200)}</div></details>`;

const PANEL = {
  // Today: absolute, with the cap that assumes a bar at the top of the viewport (navbar.scoped.scss).
  today: '#menu { position: relative; } #panel { position: absolute; top: 100%; left: 0; max-height: calc(100vh - 100% - 1rem); }',
  // Fixed and anchored, but with today's cap: 100% is now the viewport's height.
  'same cap': '#toggle { anchor-name: --menu; } #panel { position: fixed; position-anchor: --menu; position-area: bottom span-right; max-height: calc(100vh - 100% - 1rem); }',
  // In a position-area, percentages are of the area: the room below the bar.
  anchored: '#toggle { anchor-name: --menu; } #panel { position: fixed; position-anchor: --menu; position-area: bottom span-right; max-height: calc(100% - 1rem); }',
};

const page = (how, box, top) => `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; height: 2000px; }
  .bar { position: absolute; top: ${top}px; left: 100px; width: 500px; height: 40px; ${box} }
  summary { display: block; height: 40px; width: 100px; }
  #sub-toggle { height: 24px; }
  #panel { box-sizing: border-box; width: 200px; overflow-y: auto; background: #ddd; }
  #panel a { display: block; height: 24px; }
  /* The reveal on focus, until hydration: a closed details' content is skipped, so it is shown by its pseudo-element. */
  #menu:focus-within::details-content { content-visibility: visible; }
  ${PANEL[how]}
</style><div class="bar">${menu}</div>`;

const measure = () => {
  const panel = document.getElementById('panel');
  const box = panel.getBoundingClientRect();
  const toggle = document.getElementById('toggle').getBoundingClientRect();
  const sub = document.getElementById('sub-panel').getBoundingClientRect();
  const at = (y) => !!document.elementFromPoint(box.left + 20, y)?.closest('#panel');
  return {
    height: Math.round(box.height),
    below: Math.round(box.top - toggle.bottom),
    room: Math.round(innerHeight - box.bottom),
    scrolls: panel.scrollHeight > panel.clientHeight + 1,
    reach: box.height > 4 && at(box.top + 2) && at(Math.min(box.bottom, innerHeight) - 4),
    inline: Math.round(sub.width) > 0 && sub.left >= box.left && sub.right <= box.right + 1,
  };
};

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1000, height: 600 } });
  const tab = await context.newPage();
  let html = '';
  await tab.route('http://spike.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
  console.log(`\n${engine.name()} ${browser.version()}`);
  for (const how of Object.keys(PANEL))
    for (const [name, box, top] of [['page, bar at the top', '', 0], ['page, bar at 200px', '', 200], ['overflow: hidden, at 200px', 'overflow: hidden;', 200]]) {
      html = page(how, box, top);
      await tab.goto(`http://spike.test/${encodeURIComponent(how + name)}`);
      await tab.click('#toggle');
      const open = await tab.evaluate(measure);
      // Opened by its attribute: a panel of no height has no submenu to click.
      await tab.evaluate(() => document.getElementById('sub').setAttribute('open', ''));
      const sub = await tab.evaluate(measure);
      const show = (m) => `${m.height}px, ${m.below} below the bar, ${m.room}px left, ${m.scrolls ? 'scrolls' : 'no scroll'}, ${m.reach ? 'reachable' : 'CUT OFF'}`;
      console.log(`${how.padEnd(9)} ${name.padEnd(27)} open: ${show(open)} | submenu open: ${show(sub)}, ${sub.inline ? 'inline' : 'NOT INLINE'}`);
    }
  // Focus alone, with the menu closed.
  html = page('anchored', 'overflow: hidden;', 200);
  await tab.goto('http://spike.test/focus');
  await tab.focus('#toggle');
  const revealed = await tab.evaluate(measure);
  console.log(`focus     reveals a closed menu: ${revealed.height > 4 && revealed.reach}`);
  await browser.close();
}
