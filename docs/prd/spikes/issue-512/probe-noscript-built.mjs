// #512 S8, on what was built: More and the navbar's dropdown from the fronts' own server markup (server.ts), with
// JavaScript off, in boxes that clip.
//   (the harness running: vite --config docs/prd/spikes/issue-512/vite.config.mts)
//   node docs/prd/spikes/issue-512/probe-noscript-built.mjs [engines=chromium,firefox,webkit]
import { chromium, firefox, webkit } from 'playwright';

const engines = { chromium, firefox, webkit };
const BOXES = { plain: '', clip: 'overflow: hidden;', dock: 'overflow: hidden; contain: layout paint style;' };
const CASES = [
  ...Object.keys(BOXES).flatMap((box) => [['more', box, 40, 3, 'ltr'], ['navbar', box, 40, 3, 'ltr']]),
  ['more', 'dock', 40, 30, 'ltr'],
  ['more', 'dock', 540, 30, 'ltr'],
  ['more', 'dock', 540, 3, 'page'],
  ['more', 'dock', 40, 3, 'box'],
  ['navbar', 'clip', 200, 30, 'ltr'],
  ['navbar', 'clip', 520, 30, 'ltr'],
  ['navbar', 'clip', 40, 3, 'page'],
  ['navbar', 'clip', 40, 3, 'box'],
];
const PARTS = {
  more: { toggle: '.priority-nav-more-toggle', panel: '.priority-nav-overflow', anchor: '.priority-nav' },
  navbar: { toggle: 'summary.nav-link', panel: '.nav-item.dropdown > .dropdown-menu', anchor: 'summary.nav-link' },
};

const measure = ({ panel, anchor }) => {
  const el = document.querySelector(panel);
  const box = el.getBoundingClientRect();
  const from = document.querySelector(anchor).getBoundingClientRect();
  const points = Array.from({ length: 10 }, (_, i) => [0.1, 0.5, 0.9].map((x) => [box.left + box.width * x, box.top + (box.height * (i + 0.5)) / 10])).flat();
  const hit = points.filter(([x, y]) => el.contains(document.elementFromPoint(x, y))).length;
  const rtl = getComputedStyle(document.querySelector(anchor)).direction === 'rtl';
  const near = (a, b) => Math.abs(a - b) < 3;
  return {
    hit: Math.round((100 * hit) / points.length),
    side: near(box.top, from.bottom) ? 'below' : near(box.bottom, from.top) ? 'above' : `LOOSE (${Math.round(box.top)} vs ${Math.round(from.bottom)})`,
    edge: near(box.left, from.left) ? 'left edge' : near(box.right, from.right) ? 'right edge' : `NO EDGE (${Math.round(box.left)}-${Math.round(box.right)} vs ${Math.round(from.left)}-${Math.round(from.right)})`,
    size: `${Math.round(box.top)}-${Math.round(box.bottom)}${el.scrollHeight > el.clientHeight + 1 ? ', scrolls' : ''}`,
    rtl,
  };
};

for (const name of (process.argv[2] ?? 'chromium,firefox,webkit').split(',')) {
  const browser = await engines[name].launch();
  const live = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await live.goto('http://127.0.0.1:4811/server.html');
  await live.waitForFunction(() => window.loaded, null, { timeout: 30000 });
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 900, height: 600 } });
  for (const [scene, box, top, items, dir] of CASES) {
    const html = await live.evaluate((args) => window.markup(args), { scene, box: BOXES[box], top, items, dir });
    const tab = await context.newPage();
    let line;
    try {
      await tab.setContent(html);
      const { toggle } = PARTS[scene];
      await tab.locator(toggle).first().focus();
      await tab.keyboard.press('Enter');
      if (scene === 'navbar') await tab.evaluate(() => document.querySelector('.dropdown-submenu').setAttribute('open', ''));
      const r = await tab.evaluate(measure, PARTS[scene]);
      line = `${String(r.hit).padStart(3)}% pressable, ${r.side}, ${r.edge}, ${r.size}`;
    } catch (error) {
      line = `FAILED ${error.message.split('\n')[0]}`;
    }
    console.log(`${name.padEnd(8)} ${scene.padEnd(6)} ${box.padEnd(5)} top ${String(top).padStart(3)} ${String(items).padStart(2)} items ${dir.padEnd(4)} ${line}`);
    await tab.close();
  }
  await browser.close();
}
