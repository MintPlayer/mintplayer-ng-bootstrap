// S2: frames, the cost of a render, the frame after a gesture, and the pointer, per front.
//   node docs/prd/spikes/issue-187/fronts/probe-surface.mjs [fronts] [memo 0|1]
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const fronts = (process.argv[2] ?? 'angular,react,vue,lit').split(',');
const memo = process.argv[3] ?? '0';
/** `plain`: the first version, without a layer while moving, the larger box and the repaint. */
const extra = process.argv[4] ? `&${process.argv[4]}` : '';
const FRAMES = 90;
const { base, close } = await serve();
const browser = await chromium.launch({ channel: 'chromium' });

/** Runs `step(frame)` once per frame; the intervals between frames in ms. */
const run = (page, body) => page.evaluate(async ([source, frames]) => {
  const step = new Function('i', 'n', 'flow', source);
  const times = [];
  await new Promise((done) => {
    let i = 0;
    const tick = (now) => {
      times.push(now);
      if (i > frames) return done();
      step(i, frames, window.flow);
      i += 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const gaps = times.slice(1).map((t, k) => t - times[k]).sort((a, b) => a - b);
  return { p95: gaps[Math.floor(gaps.length * 0.95)], worst: gaps.at(-1), within: gaps.filter((g) => g < 17.5).length / gaps.length };
}, [body, FRAMES]);

// Control: an empty page, so a busy computer shows.
const idle = await browser.newPage();
const control = async (when) => { const r = await run(idle, ''); console.log('idle page ' + when + ': in time ' + (r.within * 100).toFixed(0) + '%  p95 ' + r.p95.toFixed(1)); };
await control('before');

for (const front of fronts) {
  await idle.bringToFront();
  await control('before ' + front);
  const open = async (query) => {
    const page = await browser.newPage({ viewport: { width: 1420, height: 880 } });
    page.on('pageerror', (e) => console.log(`${front} ERROR ${e.message.slice(0, 200)}`));
    await page.goto(`${base}/${front}/?memo=${memo}${extra}${query}`);
    await page.waitForFunction(() => window.flow && document.querySelector('[data-ready]'), null, { timeout: 10000 });
    await page.waitForTimeout(200);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const busy = async (name = 'TaskDuration') => {
      const { metrics } = await cdp.send('Performance.getMetrics');
      return metrics.find((m) => m.name === name).value * 1000;
    };
    const measured = async (name, body) => {
      const before = await busy();
      const r = await run(page, body);
      const cpu = (await busy()) - before;
      console.log(`${front.padEnd(8)} ${name.padEnd(34)} in time ${(r.within * 100).toFixed(0).padStart(3)}%  p95 ${r.p95.toFixed(1)}  worst ${r.worst.toFixed(1)}  main thread ${(cpu / FRAMES).toFixed(2)} ms/frame`);
    };
    return { page, measured, busy };
  };

  const culled = await open('');
  console.log(`${front}: ${await culled.page.evaluate(() => window.flow.rendered())} blocks rendered at 100%, culled`);
  await culled.measured('pan 14 px a frame, culled', 'flow.paintView({ x: -i * 14, y: -i * 6, zoom: 1 });');
  await culled.measured('zoom 100% to 25% and back, culled', 'const z = 1 - 0.75 * Math.sin((i / n) * Math.PI); flow.paintView({ x: 0, y: 0, zoom: z });');
  await culled.page.close();

  const all = await open('&cull=0');
  await all.measured('pan, all 500', 'flow.paintView({ x: -i * 14, y: -i * 6, zoom: 1 });');
  await all.measured('pan at 25%, all 500 in the window', 'flow.paintView({ x: -i, y: -i, zoom: 0.25 });');
  await all.measured('drag 1', 'if (i === 0) { flow.paintView({ x: 0, y: 0, zoom: 1 }); flow.startDrag(["b52"]); } flow.paintDrag(i * 2, i); if (i === n) flow.endDrag("commit");');
  await all.measured('drag 50', 'if (i === 0) flow.startDrag(Array.from({ length: 50 }, (_, k) => "b" + (k + 50))); flow.paintDrag(i * 2, i); if (i === n) flow.endDrag("commit");');
  await all.measured('drag 50 and a mark each frame', 'if (i === 0) flow.startDrag(Array.from({ length: 50 }, (_, k) => "b" + (k + 50))); flow.mark(["b" + (i % 100)]); flow.paintDrag(i * 2, i); if (i === n) flow.endDrag("cancel");');

  // What one render costs, everything rendered: one block changed, 40 times.
  const cost = async (page, busy, label) => {
    const before = await busy();
    const script = await busy('ScriptDuration');
    await page.evaluate(async () => {
      for (let i = 1; i <= 40; i += 1) {
        window.flow.setBlocks((blocks) => blocks.map((b, k) => (k === 30 ? { ...b, x: b.x + 1 } : b)));
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 4)));
      }
    });
    console.log(`${front.padEnd(8)} one render, ${label}: ${(((await busy()) - before) / 40).toFixed(2)} ms, of which script ${(((await busy('ScriptDuration')) - script) / 40).toFixed(2)}`);
  };
  await cost(all.page, all.busy, '500 blocks');
  await all.page.close();
  const some = await open('');
  await cost(some.page, some.busy, `${await some.page.evaluate(() => window.flow.rendered())} blocks`);

  // The frames after a gesture: does the block ever step back?
  const page = some.page;
  for (const how of ['commit', 'cancel', 'refuse']) {
    const seen = await page.evaluate(async (end) => {
      const el = () => document.querySelector('.flow-block[data-id="b2"]').getBoundingClientRect().x;
      const flow = window.flow;
      const start = el();
      flow.startDrag(['b2']);
      for (let i = 1; i <= 5; i += 1) { flow.paintDrag(i * 10, 0); await new Promise(requestAnimationFrame); }
      flow.endDrag(end);
      const xs = [];
      const seen = new MutationObserver(() => xs.push(el()));
      seen.observe(document.querySelector('.flow-scene'), { subtree: true, attributes: true, attributeFilter: ['style'] });
      for (let i = 0; i < 12; i += 1) { xs.push(el()); await new Promise(requestAnimationFrame); }
      seen.disconnect();
      return { expected: start + (end === 'commit' ? 50 : 0), xs: [...new Set(xs)] };
    }, how);
    console.log(`${front.padEnd(8)} after ${how}: ${seen.xs.length === 1 && Math.abs(seen.xs[0] - seen.expected) < 0.01 ? 'right in every frame' : `WRONG ${JSON.stringify(seen)}`}`);
  }

  // A render for another reason in the middle of a drag.
  const during = await page.evaluate(async () => {
    const el = () => document.querySelector('.flow-block[data-id="b3"]').getBoundingClientRect().x;
    const start = el();
    window.flow.startDrag(['b3']);
    window.flow.paintDrag(70, 0);
    window.setTick(7);
    const xs = [];
    for (let i = 0; i < 12; i += 1) { await new Promise(requestAnimationFrame); xs.push(el() - start); }
    const rendered = document.querySelector('[data-tick]').getAttribute('data-tick');
    window.flow.endDrag('cancel');
    return { rendered, xs: [...new Set(xs)] };
  });
  console.log(`${front.padEnd(8)} another render during a drag (tick ${during.rendered}): ${JSON.stringify(during.xs)}, expected [70]`);

  // The real pointer at three zooms.
  for (const zoom of [0.25, 1, 4]) {
    await page.evaluate((z) => { window.flow.paintView({ x: 0, y: 0, zoom: z }); window.flow.commitView(); }, zoom);
    // Back to its place first, or it is outside the window at 400%.
    await page.evaluate(() => window.flow.setBlocks((blocks) => blocks.map((b, i) => (i === 0 ? { ...b, x: 20, y: 20 } : b))));
    await page.waitForTimeout(80);
    const box = () => page.evaluate(() => { const r = document.querySelector('.flow-block[data-id="b0"]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const a = await box();
    await page.mouse.move(a.x + a.w / 2, a.y + a.h / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.w / 2 + 61, a.y + a.h / 2 + 37, { steps: 4 });
    const mid = await box();
    await page.mouse.up();
    await page.waitForTimeout(80);
    const b = await box();
    console.log(`${front.padEnd(8)} pointer at ${zoom * 100}%: moved ${(mid.x - a.x).toFixed(2)},${(mid.y - a.y).toFixed(2)}, after the drop ${(b.x - a.x).toFixed(2)},${(b.y - a.y).toFixed(2)}, expected 61,37`);
  }
  await page.close();
}
await idle.bringToFront();
await control('after');
await browser.close();
close();
