// S2b: a button dragged out of a pane that goes to the background mid-drag. Needs harness.mjs running.
// Run it with probe-browsers.mjs, or with the Playwright MCP tool `browser_run_code_unsafe` (filename).
async (page) => {
  const out = {};
  const open = async () => {
    await page.goto('about:blank');
    await page.goto('http://127.0.0.1:4790/#tabs');
    await page.waitForFunction(() => window.ready && document.querySelector('.dock-tab[data-pane="b"]') && document.querySelector('[data-bb-command], [data-sortable-item]'));
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.lost = [];
      ['pointercancel', 'lostpointercapture'].forEach((type) => document.addEventListener(type, () => window.lost.push(type), true));
    });
  };
  const button = async (bar) => page.evaluate((name) => {
    const items = [...window.bars[name].querySelectorAll('[data-sortable-item]')].filter((el) => !el.querySelector('[data-sortable-item]'));
    const r = items[0].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, right: r.right };
  }, bar);
  const state = () => page.evaluate(() => {
    const host = window.bars.a.closest('.dock-pane-content');
    const active = document.activeElement;
    return {
      hidden: host.hidden,
      parked: !!host.closest('.dock-parking'),
      dragging: !!document.querySelector('[data-sortable-dragging]'),
      front: [...document.querySelectorAll('.dock-tab[aria-selected="true"]')].map((t) => t.dataset.pane).join(),
      events: window.lost.join(),
      focus: active === document.body ? 'body' : (active.getAttribute('aria-label') || active.textContent.trim()).slice(0, 40),
    };
  });
  const groups = () => page.evaluate(() => Object.entries(window.groups).map(([k, v]) => k + ':' + v.map((g) => g.buttons.map((b) => b.command).join('+')).join('|')).join('  '));
  const begin = async () => {
    const from = await button('a');
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 10, from.y + 10, { steps: 3 });
    await page.evaluate(() => document.querySelector('.dock-tab[data-pane="b"]').click());
    await page.waitForTimeout(200);
  };

  await open();
  out.before = await groups();
  await begin();
  out.midDrag = await state();
  const to = await button('b');
  await page.mouse.move(to.x - 30, to.y, { steps: 4 });
  await page.mouse.move(to.right - 3, to.y, { steps: 4 });
  out.overB = await state();
  await page.mouse.up();
  await page.waitForTimeout(400);
  out.dropped = await state();
  out.after = await groups();

  await open();
  await begin();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  out.escape = await state();
  await page.mouse.up();
  out.escapeGroups = await groups();
  // The first pane comes back whole.
  await page.evaluate(() => document.querySelector('.dock-tab[data-pane="a"]').click());
  await page.waitForTimeout(200);
  out.back = await state();
  return JSON.stringify(out, null, 1);
}
