// Spike S6 (#483): a button bar inside a dock toolbar, in the ng demo's CAD dock. Throwaway.
// Needs the ng demo on 4483:  npx nx serve ng-bootstrap-demo --port=4483
//   node docs/prd/spikes/issue-483/s6-dock.mjs > s6.json
// A stand-in bar (a clipping host around a nowrap strip of 14 buttons) replaces the Standard toolbar's content.
//   dock as is: the pane content is flex: 0 0 auto (#474), so it keeps its full width.
//   opt-in:    the pane content is flex: 0 1 auto; min-width: 0, so it shrinks with the toolbar.
import { chromium, firefox, webkit } from 'playwright';

const URL = 'http://localhost:4483/enterprise/dock';
const out = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const inject = () => {
  const bar = document.querySelector('.dock-toolbar[data-pane="standard"]');
  const content = bar.querySelector('.dock-pane-content');
  content.querySelector('.cad-toolbar').style.display = 'none';
  const host = document.createElement('div');
  host.id = 'standin';
  host.style.cssText = 'overflow:hidden;min-width:0;display:block';
  host.innerHTML = `<div style="display:flex;flex-wrap:nowrap;gap:2px">${Array.from({ length: 14 }, (_, i) =>
    `<button class="btn btn-sm btn-outline-secondary" style="flex:none">Cmd ${i}</button>`).join('')}</div>`;
  content.append(host);
};
const measure = () => {
  const bar = document.querySelector('.dock-toolbar[data-pane="standard"]');
  const body = bar.querySelector('.dock-toolbar__body');
  const host = document.getElementById('standin');
  return {
    toolbar: Math.round(bar.getBoundingClientRect().width),
    bodyClient: body.clientWidth, bodyScroll: body.scrollWidth,
    host: host.clientWidth, strip: host.firstElementChild.scrollWidth,
    dockOverflowing: bar.getAttribute('data-overflowing'),
  };
};

for (const [name, type] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await type.launch();
  const r = (out[name] = {});
  try {
    const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
    await page.goto(URL);
    const dock = page.locator('[aria-label="Drawing workspace"][data-mp-hydrated]');
    await dock.waitFor({ timeout: 60_000 });
    await dock.scrollIntoViewIfNeeded();
    await page.evaluate(inject);
    for (const width of [1400, 900, 600]) {
      await page.setViewportSize({ width, height: 900 });
      await wait(400);
      r[`asIs_${width}`] = await page.evaluate(measure);
    }
    await page.evaluate(() => {
      const c = document.querySelector('.dock-toolbar[data-pane="standard"] .dock-pane-content');
      c.style.flex = '0 1 auto'; c.style.minWidth = '0';
    });
    for (const width of [1400, 900, 600]) {
      await page.setViewportSize({ width, height: 900 });
      await wait(400);
      r[`optIn_${width}`] = await page.evaluate(measure);
    }
    // Layering: the dock's stacking context, and a body-level overlay (z 1000, Bootstrap's dropdown) over the dock.
    r.layering = await page.evaluate(() => {
      const root = document.querySelector('[aria-label="Drawing workspace"]');
      const cs = getComputedStyle(root);
      const ov = document.createElement('div');
      const rr = root.getBoundingClientRect();
      ov.style.cssText = `position:fixed;left:${rr.left + 20}px;top:${rr.top + 20}px;width:50px;height:50px;z-index:1000`;
      document.body.append(ov);
      const top = document.elementFromPoint(rr.left + 30, rr.top + 30) === ov;
      ov.remove();
      const floats = [...root.querySelectorAll('.dock-floating')].map((f) => getComputedStyle(f).zIndex);
      return { rootPosition: cs.position, rootZ: cs.zIndex, rootIsolation: cs.isolation, overlayOnTop: top, floatingZ: floats };
    });
  } catch (e) {
    r.error = String(e);
  }
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
