// S5b: which element gets the `click` of a press on a title, and does a prevented Space still click?
// Needs harness.mjs running. Run it with probe-browsers.mjs, or with the Playwright MCP tool `browser_run_code_unsafe`.
async (page) => {
  const out = {};
  const open = async (scene) => {
    await page.goto('about:blank');
    await page.goto('http://127.0.0.1:4790/#' + scene);
    await page.waitForFunction(() => window.ready && document.querySelector('.dock-floating__title, .dock-caption__title:not([disabled])'), null, { timeout: 10000 });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.clicks = [];
      document.addEventListener('click', (e) => window.clicks.push((e.target.className || e.target.tagName) + ' detail=' + e.detail), true);
    });
  };
  const clicks = () => page.evaluate(() => window.clicks.splice(0).join(' ; ') || 'none');
  const spot = (selector) => page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + 12, y: r.top + r.height / 2 };
  }, selector);

  await open('floating');
  const title = '.dock-floating__title[data-pane="a"]';
  let at = await spot(title);
  await page.mouse.click(at.x, at.y);
  out['floating: press'] = await clicks();
  at = await spot(title);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 60, at.y + 40, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  out['floating: drag'] = await clicks();
  at = await spot('.dock-floating__title[data-pane="b"]');
  await page.mouse.click(at.x, at.y);
  out['floating: press, movable false (disabled title)'] = await clicks();

  await open('captions');
  await page.locator('.dock-caption__title[data-pane="a"]').focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  out['caption: Space'] = await clicks();
  await page.keyboard.press('Escape');
  await page.locator('.dock-caption__title[data-pane="a"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  out['caption: Enter'] = await clicks();
  return JSON.stringify(out, null, 1);
}
