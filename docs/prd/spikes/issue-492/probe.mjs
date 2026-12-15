// Measures every scene of harness.ts, with each candidate rule, in the three engines the demos' e2e use.
//   node docs/prd/spikes/issue-492/harness.mjs            (in another shell)
//   node docs/prd/spikes/issue-492/probe.mjs [rule ...]   (default: none issue)
import * as playwright from '@playwright/test';

const rules = process.argv.slice(2).length ? process.argv.slice(2) : ['none', 'issue'];
const scenes = ['tall-tool', 'tall-doc', 'wide-tool', 'tall-split', 'fixed-tool', 'fits-tool'];

/** Sizes of the window and what is inside it, and whether each pane host can scroll its content into view. */
const measure = () => {
  const host = document.querySelector('mp-dock-manager');
  const win = host.querySelector('.dock-floating');
  const size = (el) => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; };
  const hosts = [...win.querySelectorAll('.dock-pane-content')].filter((el) => el.getBoundingClientRect().height > 0);
  return {
    dock: size(host),
    window: size(win),
    inner: size(win.querySelector('.dock-floating__stack')),
    roots: [...win.querySelector('.dock-floating__stack').children].map((el) => `${el.className.split(' ')[0]} ${size(el)}`).join(', '),
    hosts: hosts.map((el) => `${size(el)} (scroll ${el.scrollWidth}x${el.scrollHeight}, ${getComputedStyle(el).overflow})`).join(', '),
    // Can the content's far corner be reached? The host must sit inside the window and scroll to the end.
    inside: hosts.every((el) => { const r = el.getBoundingClientRect(); const wr = win.getBoundingClientRect(); return r.bottom <= wr.bottom + 1 && r.right <= wr.right + 1; }),
  };
};

for (const name of ['chromium', 'firefox', 'webkit']) {
  const browser = await playwright[name].launch();
  console.log(`== ${name}`);
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
    page.setDefaultTimeout(15_000);
    for (const rule of rules) {
      for (const scene of scenes) {
        await page.goto(`http://127.0.0.1:4792/?rule=${rule}&scene=${scene}`);
        await page.waitForFunction(() => window.ready && document.querySelector('mp-dock-manager .dock-floating .dock-pane-content'));
        await page.waitForTimeout(300);
        const m = await page.evaluate(measure);
        console.log(`${rule.padEnd(6)} ${scene.padEnd(11)} window ${m.window} inner ${m.inner} [${m.roots}] hosts ${m.hosts} inside=${m.inside}`);
      }
    }
  } catch (error) {
    console.log(`FAILED: ${error.message}`);
  } finally {
    await browser.close();
  }
}
