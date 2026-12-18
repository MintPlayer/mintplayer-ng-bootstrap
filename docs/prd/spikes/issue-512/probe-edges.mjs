// The edges of a More panel in the top layer (#512 S2), in Chromium, Firefox and WebKit.
//   (both #512 harnesses running, see probe.mjs)
//   node docs/prd/spikes/issue-512/probe-edges.mjs [engines=chromium,firefox,webkit]
import { chromium, firefox, webkit } from 'playwright';
import { PNG } from 'pngjs';

const types = { chromium, firefox, webkit };
const CASES = [
  // A panel taller than the room below the nav, without and with a cap at that room.
  ['tall', 4811, 'place=dock-top&how=popover&items=30', 'fit'],
  ['tall, capped at the room', 4811, 'place=dock-top&how=popover&items=30&room=1', 'fit'],
  ['tall, bottom tray, capped', 4811, 'place=dock-bottom&how=popover&items=30&room=1', 'fit'],
  // A modal over it: today, in the top layer, in the top layer with the stack promoting.
  ['modal over it, today', 4811, 'place=plain&how=today', 'modal'],
  ['modal over it, popover', 4811, 'place=plain&how=popover', 'modal'],
  ['modal over it, popover+host', 4812, 'place=plain&how=popover', 'modal'],
  // The nav gets room for every item while open; its element moves in the document while open.
  ['widened, today', 4811, 'place=plain&how=today', 'widen'],
  ['moved, popover', 4811, 'place=plain&how=popover', 'move'],
];

for (const name of (process.argv[2] ?? 'chromium,firefox,webkit').split(',')) {
  const browser = await types[name].launch();
  for (const [label, port, query, step] of CASES) {
    const page = await browser.newPage({ viewport: { width: 700, height: 620 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let result;
    try {
      await page.goto(`http://127.0.0.1:${port}/?${query}`);
      await page.waitForFunction(() => window.loaded, null, { timeout: 15000 });
      await page.evaluate(() => window.spike.ready());
      await page.evaluate(() => window.spike.open());
      if (step === 'modal') {
        // What is painted, not what can be pressed: hit-testing skips the panel once the modal makes it inert. The
        // panel is painted red, the modal is #eee over the whole viewport.
        const at = await page.evaluate(() => window.spike.modalOpen());
        const { data } = PNG.sync.read(await page.screenshot({ clip: { ...at, width: 1, height: 1 } }));
        result = data[0] > 200 && data[1] < 50 ? 'the panel is painted OVER the modal' : 'the modal covers the panel';
      } else result = JSON.stringify(await page.evaluate((s) => window.spike[s](), step));
    } catch (error) {
      result = `FAILED ${error.message.split('\n')[0]}`;
    }
    console.log(`${name.padEnd(8)} ${label.padEnd(28)} ${result}${errors.length ? `  ERR ${errors.join('; ')}` : ''}`);
    await page.close();
  }
  await browser.close();
}
