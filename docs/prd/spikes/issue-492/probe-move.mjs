// An auto-sized floating window with two tabs: M on a tab, then B, docks the pane below the other one in the same
// window. What size does the window get, and what bounds does the layout keep? Chromium.
//   node docs/prd/spikes/issue-492/probe-move.mjs [rule ...]
import { chromium } from '@playwright/test';

const rules = process.argv.slice(2).length ? process.argv.slice(2) : ['none', 'root'];
const state = () => {
  const host = document.querySelector('mp-dock-manager');
  const win = host.querySelector('.dock-floating');
  const size = (el) => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; };
  return {
    window: size(win),
    autoHeight: win.getAttribute('data-auto-height'),
    root: host.layout.floating[0].root.kind,
    bounds: JSON.stringify(host.layout.floating[0].bounds),
    stacks: [...win.querySelectorAll('.dock-stack')].map(size).join(', '),
  };
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
for (const rule of rules) {
  await page.goto(`http://127.0.0.1:4792/?rule=${rule}&scene=two-tabs`);
  await page.waitForFunction(() => window.ready && document.querySelector('mp-dock-manager .dock-floating [role=tab]:not([disabled])'));
  await page.waitForTimeout(300);
  const before = await page.evaluate(state);
  await page.locator('mp-dock-manager .dock-floating [role=tab]').nth(1).focus();
  await page.keyboard.press('m');
  await page.keyboard.press('b');
  await page.waitForTimeout(400);
  const after = await page.evaluate(state);
  console.log(`== ${rule}\nbefore ${JSON.stringify(before)}\nafter  ${JSON.stringify(after)}`);
}
await browser.close();
