// Spikes S1-S5 (#483), static pages, in Chromium, Firefox and WebKit. Throwaway measurement script.
// Serve the repo root first:  python -m http.server 8483 --bind 127.0.0.1 --directory <repo>
//   node docs/prd/spikes/issue-483/run-spikes.mjs > spikes.json
import { chromium, firefox, webkit } from 'playwright';

const BASE = 'http://127.0.0.1:8483/docs/prd/spikes/issue-483';
const ENGINES = { chromium, firefox, webkit };
const out = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// `node run-spikes.mjs rerun`: only S5 with detached buttons and S3's probes (the second run).
const RERUN = process.argv[2] === 'rerun';
if (RERUN) {
  for (const [name, type] of Object.entries(ENGINES)) {
    const browser = await type.launch();
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await page.goto(`${BASE}/s5-bar-measure.html?detach`);
    const s5detach = await page.evaluate(() => window.run(300));
    await page.goto(`${BASE}/s3-hit-test.html`);
    const s3probes = await page.evaluate(() => window.probes());
    out[name] = { s5detach, s3probes };
    await browser.close();
  }
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}

for (const [name, type] of Object.entries(ENGINES)) {
  const browser = await type.launch();
  const r = (out[name] = {});
  try {
    for (const dpr of [1, 2]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: dpr });
      const page = await ctx.newPage();
      await page.goto(`${BASE}/s5-bar-measure.html`);
      r[`s5_dpr${dpr}`] = await page.evaluate(() => ({ run: window.run(300), shrink: window.shrinkCheck() }));
      await ctx.close();
    }

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/s2-focus-move.html`);
    r.s2 = await page.evaluate(() => window.check());

    await page.goto(`${BASE}/s3-hit-test.html`);
    r.s3 = await page.evaluate(() => ({ probes: window.probes(), bench: window.bench(2000) }));

    await page.goto(`${BASE}/s4-keys.html?step=1`);
    await page.goto(`${BASE}/s4-keys.html?step=2`);
    await page.focus('#b');
    const keys = ['Alt+ArrowLeft', 'Alt+ArrowRight', 'Alt+ArrowUp', 'Alt+ArrowDown', 'Alt+PageUp', 'Alt+PageDown', 'Alt+Home', 'Alt+End'];
    const s4 = {};
    for (const k of keys) {
      await page.keyboard.press(k);
      await wait(300);
      s4[k] = { stayed: page.url().endsWith('step=2') };
    }
    s4.delivered = await page.evaluate(() => window.log);
    // control: without preventDefault, does a synthesized Alt+ArrowLeft go Back at all?
    await page.evaluate(() => (window.prevent = false));
    await page.focus('#b');
    await page.keyboard.press('Alt+ArrowLeft');
    await wait(800);
    s4.controlWentBack = page.url().endsWith('step=1');
    r.s4 = s4;
    await ctx.close();

    if (name === 'chromium') {
      r.s1 = {};
      for (const v of ['A', 'B']) {
        for (const scenario of ['quick-body', 'hold-body', 'quick-handle', 'hold-handle']) {
          const tctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
          const tp = await tctx.newPage();
          await tp.goto(`${BASE}/s1-touch.html?v=${v}`);
          const cdp = await tctx.newCDPSession(tp);
          const x = scenario.endsWith('handle') ? 24 : 200;
          let y = 56 * 6 + 28;
          const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
          await touch('touchStart', [{ x, y }]);
          await wait(scenario.startsWith('hold') ? 700 : 30);
          for (let i = 0; i < 12; i++) { y -= 15; await touch('touchMove', [{ x, y }]); await wait(16); }
          await touch('touchEnd', []);
          await wait(300);
          r.s1[`${v}-${scenario}`] = await tp.evaluate(() => ({ ...window.events, scrollY: Math.round(window.scrollY) }));
          await tctx.close();
        }
      }
    }
  } catch (e) {
    r.error = String(e);
  }
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
