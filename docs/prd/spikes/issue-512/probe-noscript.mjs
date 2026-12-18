// S8 (#512): can a panel escape a clipping parent with JavaScript switched off, and where does it land?
//   node docs/prd/spikes/issue-512/probe-noscript.mjs
// Static markup, no library code: each page is served with scripts disabled, the toggle is clicked, and the probe reads
// where the panel is and how much of it can be pressed.
import { chromium, firefox, webkit } from 'playwright';

const BOX = {
  plain: '',
  clip: 'overflow: hidden;',
  // What `.dock` has (dock.scoped.scss:30), and its trays.
  dock: 'contain: layout paint size style; overflow: hidden;',
  transformed: 'overflow: hidden; transform: translateX(0);',
};

const button = '<button id="toggle" popovertarget="panel">More</button>';
const panel = (attrs) => `<div id="panel" ${attrs}><a href="#1">One</a><a href="#2">Two</a><a href="#3">Three</a></div>`;
const HOW = {
  // The button is the popover's implicit anchor.
  implicit: {
    html: button + panel('popover'),
    css: '#panel { position: fixed; inset: auto; margin: 0; top: anchor(bottom); right: anchor(right); position-try-fallbacks: flip-block; }',
  },
  // An anchor name on the nav.
  named: {
    html: button + panel('popover'),
    css: '.nav { anchor-name: --nav; } #panel { position: fixed; position-anchor: --nav; inset: auto; margin: 0; top: anchor(bottom); right: anchor(right); position-try-fallbacks: flip-block; }',
  },
  // No anchor positioning: what a browser without it would do with a popover that has no insets.
  'static': {
    html: button + panel('popover'),
    css: '#panel { position: absolute; inset: auto; margin: 0; }',
  },
  // No anchor positioning, and the browser's own popover styles.
  ua: { html: button + panel('popover'), css: '' },
  // No popover: a native details, whose panel is fixed and anchored.
  details: {
    html: `<details><summary id="toggle">More</summary>${panel('')}</details>`,
    css: '#toggle { anchor-name: --toggle; } #panel { position: fixed; position-anchor: --toggle; top: anchor(bottom); right: anchor(right); position-try-fallbacks: flip-block; }',
  },
};

const page = (place, how, at) => `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; height: 100vh; }
  .box { position: absolute; left: 120px; ${at === 'top' ? 'top: 90px' : 'bottom: 10px'}; width: 400px; height: 40px; ${BOX[place]} }
  .nav { display: flex; justify-content: flex-end; width: 300px; height: 40px; }
  #panel { box-sizing: border-box; width: 160px; background: #ddd; border: 1px solid; }
  #panel a { display: block; height: 30px; }
  ${HOW[how].css}
</style><div class="box"><div class="nav">${HOW[how].html}</div></div>`;

const measure = () => {
  const box = document.getElementById('panel').getBoundingClientRect();
  const toggle = document.getElementById('toggle').getBoundingClientRect();
  const hit = [];
  for (let x = 0; x < 7; x++)
    for (let y = 0; y < 7; y++)
      hit.push(!!document.elementFromPoint(box.left + ((x + 0.5) * box.width) / 7, box.top + ((y + 0.5) * box.height) / 7)?.closest('#panel'));
  const above = box.bottom <= toggle.top + 1;
  return {
    pressable: box.width ? Math.round((100 * hit.filter(Boolean).length) / hit.length) : null,
    // The distance between the panel and the toggle, and between their right ends.
    gap: Math.round(above ? toggle.top - box.bottom : box.top - toggle.bottom),
    end: Math.round(box.right - toggle.right),
    above,
  };
};

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1000, height: 600 } });
  const tab = await context.newPage();
  let html = '';
  await tab.route('http://spike.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
  console.log(`\n${engine.name()} ${browser.version()}`);
  for (const how of Object.keys(HOW))
    for (const at of ['top', 'bottom']) {
      const cells = [];
      for (const place of Object.keys(BOX)) {
        html = page(place, how, at);
        await tab.goto(`http://spike.test/${how}-${at}-${place}`);
        await tab.click('#toggle');
        const m = await tab.evaluate(measure);
        cells.push(`${place}: ${m.pressable === null ? 'not shown' : `${m.pressable}% gap ${m.gap} end ${m.end}${m.above ? ' above' : ''}`}`);
      }
      console.log(`${how.padEnd(9)} ${at.padEnd(6)} ${cells.join(' | ')}`);
    }
  // Tab from the toggle, and Escape, without script.
  html = page('dock', 'implicit', 'top');
  await tab.goto('http://spike.test/keys');
  await tab.focus('#toggle');
  await tab.keyboard.press('Enter');
  const open = await tab.evaluate(() => document.getElementById('panel').matches(':popover-open'));
  await tab.keyboard.press('Tab');
  const focus = await tab.evaluate(() => document.activeElement?.textContent);
  await tab.keyboard.press('Escape');
  const closed = await tab.evaluate(() => !document.getElementById('panel').matches(':popover-open'));
  console.log(`keys      Enter opens: ${open}, Tab goes to: ${focus}, Escape closes: ${closed}`);
  await browser.close();
}
