// #512 S7 and S9, in Chromium, Firefox and WebKit (popups.ts says what each scene is).
//   (both #512 harnesses running, see probe.mjs)
//   node docs/prd/spikes/issue-512/probe-popups.mjs [engines=chromium,firefox,webkit]
import { chromium, firefox, webkit } from 'playwright';
import { PNG } from 'pngjs';

const types = { chromium, firefox, webkit };
const CASES = [
  ...(process.argv[3]?.split(',') ?? ['typeahead', 'navbar']).filter((scene) => ['typeahead', 'navbar'].includes(scene)).flatMap((scene) => ['plain', 'clip', 'dock-top'].map((place) => [4811, `scene=${scene}&place=${place}`])),
  ...(process.argv[3]?.split(',') ?? ['filter', 'picker', 'fade']).filter((scene) => ['filter', 'picker', 'fade'].includes(scene)).flatMap((scene) => [4811, 4812].map((port) => [port, `scene=${scene}`])),
];

for (const name of (process.argv[2] ?? 'chromium,firefox,webkit').split(',')) {
  const browser = await types[name].launch();
  for (const [port, query] of CASES) {
    const page = await browser.newPage({ viewport: { width: 900, height: 620 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // What is painted, not what can be pressed: a modal makes what is behind it inert.
    const red = async ({ x, y }) => {
      const { data } = PNG.sync.read(await page.screenshot({ clip: { x, y, width: 1, height: 1 } }));
      return { rgb: [...data.slice(0, 3)].join(','), pure: data[0] > 250 && data[1] < 5 };
    };
    let result;
    try {
      await page.goto(`http://127.0.0.1:${port}/popups.html?${query}`);
      await page.waitForFunction(() => window.loaded, null, { timeout: 20000 });
      const found = await page.evaluate(() => window.spike.run());
      if (found.pixel) {
        const open = await red(found.pixel);
        result = `the popover is ${open.pure ? 'OVER' : 'behind'} the modal (${open.rgb})`;
        if (query.includes('fade')) {
          const { leaving } = await page.evaluate(() => window.spike.close());
          const fading = await red(found.pixel);
          result += `, while it fades${leaving ? '' : ' (NOT FADING)'}: ${fading.pure ? 'OVER' : 'behind'} (${fading.rgb})`;
        }
      } else result = JSON.stringify(found);
    } catch (error) {
      result = `FAILED ${error.message.split('\n')[0]}`;
    }
    console.log(`${name.padEnd(8)} ${port === 4812 ? 'promote' : 'today  '} ${query.padEnd(32)} ${result}${errors.length ? `  ERR ${errors.join('; ').slice(0, 160)}` : ''}`);
    await page.close();
  }
  await browser.close();
}
