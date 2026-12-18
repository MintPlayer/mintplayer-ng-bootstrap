// Drives the #512 harness in Chromium, Firefox and WebKit.
//   (the harness running twice: vite --config …/vite.config.mts, and again with PROMOTE=1 PORT=4812 for popover+host)
//   node docs/prd/spikes/issue-512/probe.mjs [engines=chromium,firefox,webkit] [places=all] [hows=all]
// Per case: how much of the open panel can be pressed, its distance from its place beside the nav (dx/dy), where Tab
// goes from More, and how much of a dropdown opened from inside the panel can be pressed.
import { chromium, firefox, webkit } from 'playwright';

const types = { chromium, firefox, webkit };
const engines = (process.argv[2] ?? 'chromium,firefox,webkit').split(',');
const pick = (arg, all) => (!arg || arg === 'all' ? all : arg.split(','));
const places = pick(process.argv[3], ['plain', 'clip', 'dock-top', 'dock-bottom', 'dock-left', 'dock-float', 'transformed', 'dock-top:rtl']);
const hows = pick(process.argv[4], ['today', 'fixed', 'popover', 'popover+host', 'body']);

for (const name of engines) {
  const browser = await types[name].launch();
  for (const spot of places) {
    for (const how of hows) {
      const page = await browser.newPage({ viewport: { width: 700, height: 620 } });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const [place, rtl] = spot.split(':');
      const [mode, host] = how.split('+');
      let line = '';
      try {
        await page.goto(`http://127.0.0.1:${host ? 4812 : 4811}/?place=${place}&how=${mode}${rtl ? '&rtl=1' : ''}`);
        await page.waitForFunction(() => window.loaded, null, { timeout: 15000 });
        await page.evaluate(() => window.spike.ready());
        const count = await page.evaluate(() => window.spike.inMore());
        await page.evaluate(() => window.spike.open());
        const r = await page.evaluate(() => window.spike.report());
        await page.evaluate(() => window.spike.focusMore());
        await page.keyboard.press(name === 'webkit' ? 'Alt+Tab' : 'Tab');
        const tab = await page.evaluate(() => window.spike.focused());
        const nested = await page.evaluate(() => window.spike.nested());
        line = `${String(count).padStart(2)} in More  pressable ${String(r.hit).padStart(3)}%  off by ${r.dx},${r.dy}  Tab -> ${tab || '?'}  dropdown inside: ${nested.hit}% (More ${nested.expanded === 'true' ? 'open' : 'closed'})`;
      } catch (error) {
        line = `FAILED ${error.message.split('\n')[0]}`;
      }
      console.log(`${name.padEnd(8)} ${spot.padEnd(12)} ${how.padEnd(12)} ${line}${errors.length ? `  ERR ${errors.join('; ')}` : ''}`);
      await page.close();
    }
  }
  await browser.close();
}
