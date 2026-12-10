// Spike S4 (#481): an initial tree width that the splitter adopts and that locks nothing.
// Throwaway. Emulates PRD D7's `initialSize` without a code change: a stylesheet present before hydration
// (as the server HTML would carry it) gives the tree's splitter pane a flex-basis. Measures first paint, the
// width after hydration, the dividers, a window resize and the narrow layout.
//   node docs/prd/spikes/issue-481/s4-tree-width.mjs [engine]
import { chromium, firefox, webkit } from 'playwright';

const DEMOS = { ng: 'http://localhost:4200', react: 'http://localhost:4000', vue: 'http://localhost:4100' };
const ENGINES = { chromium, firefox, webkit };
const only = process.argv[2];

const treeWidth = (page) =>
  page.evaluate(() => {
    const host = document.querySelector('[aria-label="Drawing library"]');
    const pane = host?.querySelector('.tree-pane')?.closest('.splitter-pane');
    return pane ? Math.round(pane.getBoundingClientRect().width) : null;
  });

async function run(page, base, basis) {
  const out = { basis };
  await page.setViewportSize({ width: 1280, height: 900 });
  // The style lands before any script runs, like a server-rendered flex-basis would.
  await page.addInitScript((basis) => {
    window.__firstPaint = null;
    document.addEventListener('DOMContentLoaded', () => {
      if (basis) {
        const style = document.createElement('style');
        style.textContent = `[aria-label="Drawing library"] .splitter-pane:has(> .tree-pane) { flex: 0 0 ${basis}; }`;
        document.head.append(style);
      }
      const host = document.querySelector('[aria-label="Drawing library"]');
      const pane = host?.querySelector('.tree-pane')?.closest('.splitter-pane');
      window.__firstPaint = {
        tree: pane ? Math.round(pane.getBoundingClientRect().width) : null,
        hydrated: !!host?.hasAttribute('data-mp-hydrated'),
      };
    });
  }, basis);
  await page.goto(`${base}/enterprise/file-manager`);
  const fm = page.getByRole('region', { name: 'Drawing library' });
  await fm.and(page.locator('[data-mp-hydrated]')).waitFor({ timeout: 30_000 });
  await page.waitForTimeout(300);
  out.beforeHydration = await page.evaluate(() => window.__firstPaint);
  out.afterHydration = await treeWidth(page);
  out.splitWidth = await fm.locator('.split-area').evaluate((e) => Math.round(e.getBoundingClientRect().width));
  // The divider stays live: focusable, and its keys move it.
  const divider = fm.locator('.splitter-divider[tabindex="0"]').first();
  out.dividerLive = (await divider.count()) > 0;
  if (out.dividerLive) {
    await divider.focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(100);
    out.afterArrowRight = await treeWidth(page);
    out.dividerValue = await divider.getAttribute('aria-valuenow');
  }
  // A narrower window: does the tree keep its px, or its share?
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.waitForTimeout(400);
  out.at1000 = { tree: await treeWidth(page), split: await fm.locator('.split-area').evaluate((e) => Math.round(e.getBoundingClientRect().width)) };
  // The narrow layout still collapses the tree and opens the drawer.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  out.at390 = { tree: await treeWidth(page) };
  const folders = fm.locator('[data-fm-folders]');
  if (await folders.isVisible()) {
    await folders.click();
    await page.waitForTimeout(200);
    out.at390.drawerOpen = await fm.locator('.tree-pane').evaluate((p) => p.matches(':popover-open'));
    out.at390.drawerWidth = await fm.locator('.tree-pane').evaluate((p) => Math.round(p.getBoundingClientRect().width));
  }
  return out;
}

const results = {};
for (const [engineName, engine] of Object.entries(ENGINES)) {
  if (only && only !== engineName) continue;
  const browser = await engine.launch();
  for (const [demo, base] of Object.entries(DEMOS)) {
    for (const basis of [null, '240px', '25%']) {
      const page = await browser.newPage();
      try {
        results[`${engineName}/${demo}/${basis ?? 'none'}`] = await run(page, base, basis);
      } catch (e) {
        results[`${engineName}/${demo}/${basis ?? 'none'}`] = { error: String(e.message).split('\n')[0] };
      }
      await page.close();
    }
  }
  await browser.close();
}
console.log(JSON.stringify(results));
