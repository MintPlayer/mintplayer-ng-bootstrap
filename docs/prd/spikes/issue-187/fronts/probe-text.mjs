// S2: text at four zooms in three engines, during a zoom and at rest. Writes PNGs to out/text and compares each with a
// chart that was drawn at that zoom from the start: 0 is "the same sharpness".
//   node docs/prd/spikes/issue-187/fronts/probe-text.mjs [query]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import * as playwright from 'playwright';
import { serve } from './serve.mjs';

const query = process.argv[2] ?? '';
const out = join(import.meta.dirname, 'out/text');
mkdirSync(out, { recursive: true });
const { base, close } = await serve();
const clip = { x: 0, y: 0, width: 600, height: 300 };

/** How strongly neighbouring pixels differ: falls when text is a stretched bitmap. */
const edges = (page, png) => page.evaluate(async (data) => {
  const image = new Image();
  image.src = `data:image/png;base64,${data}`;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const { data: px, width, height } = ctx.getImageData(0, 0, image.width, image.height);
  let sum = 0;
  for (let y = 0; y < height; y += 1) for (let x = 1; x < width; x += 1) {
    const d = px[(y * width + x) * 4] - px[(y * width + x - 1) * 4];
    sum += d * d;
  }
  return sum / (width * height);
}, png.toString('base64'));

await Promise.all(['chromium', 'firefox', 'webkit'].map(async (engine) => {
  const browser = await playwright[engine].launch();
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
    await page.goto(`${base}/vue/?${query}`);
    await page.waitForFunction(() => window.flow && document.querySelector('[data-ready]'));
    return page;
  };
  const helper = await browser.newPage();
  for (const zoom of [0.25, 1, 1.5, 4]) {
    const page = await open();
    // From 100% (or 50%) in steps, as a wheel does.
    await page.evaluate(async (z) => {
      const start = z === 1 ? 0.5 : 1;
      for (let i = 1; i <= 12; i += 1) {
        window.flow.paintView({ x: 0, y: 0, zoom: start + ((z - start) * i) / 12 });
        await new Promise(requestAnimationFrame);
      }
    }, zoom);
    const during = await page.screenshot({ clip, path: join(out, `${engine}-${zoom * 100}-during.png`) });
    await page.waitForTimeout(400);
    const after = await page.screenshot({ clip, path: join(out, `${engine}-${zoom * 100}-after.png`) });
    const fresh = await open();
    await fresh.evaluate((z) => { document.querySelector('.flow-scene').style.transform = `translate(0px, 0px) scale(${z})`; }, zoom);
    await fresh.waitForTimeout(200);
    const reference = await fresh.screenshot({ clip });
    const [d, a, r] = await Promise.all([during, after, reference].map((png) => edges(helper, png)));
    console.log(`${engine.padEnd(9)} ${String(zoom * 100).padStart(3)}%  edges during ${d.toFixed(0)}, at rest ${a.toFixed(0)}, drawn at that zoom ${r.toFixed(0)}  at rest identical: ${after.equals(reference)}`);
    await page.close();
    await fresh.close();
  }
  await browser.close();
}));
close();
