// Every box from a floating window down to its pane hosts, for one scene and each rule, in Chromium.
//   node docs/prd/spikes/issue-492/probe-split.mjs <scene> [rule ...]
import { chromium } from '@playwright/test';

const [scene = 'tall-split', ...given] = process.argv.slice(2);
const rules = given.length ? given : ['none', 'issue', 'root'];

const boxes = () => {
  const win = document.querySelector('mp-dock-manager .dock-floating');
  const rows = [];
  const walk = (el, depth) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const name = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
    rows.push(`${'  '.repeat(depth)}${name} ${Math.round(r.width)}x${Math.round(r.height)} (h ${cs.height}, flex ${cs.flex}, ${cs.display})`);
    if (!el.classList.contains('dock-pane-content')) [...el.children].forEach((child) => walk(child, depth + 1));
  };
  walk(win, 0);
  return rows.join('\n');
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
for (const rule of rules) {
  await page.goto(`http://127.0.0.1:4792/?rule=${rule}&scene=${scene}`);
  await page.waitForFunction(() => window.ready && document.querySelector('mp-dock-manager .dock-floating'));
  await page.waitForTimeout(400);
  console.log(`== ${rule}\n${await page.evaluate(boxes)}`);
}
await browser.close();
