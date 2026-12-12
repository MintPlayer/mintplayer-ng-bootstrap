// S2b, touch: the same drag with a finger, through CDP (Chromium only). Needs harness.mjs running.
// Run with the Playwright MCP tool `browser_run_code_unsafe` (filename).
async (page) => {
  const out = {};
  await page.goto('about:blank');
  await page.goto('http://127.0.0.1:4790/#tabs');
  await page.waitForFunction(() => window.ready && document.querySelector('.dock-tab[data-pane="b"]') && document.querySelector('[data-sortable-item]'), null, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.seen = [];
    ['pointerdown', 'pointercancel', 'lostpointercapture', 'pointerup', 'touchcancel'].forEach((type) => document.addEventListener(type, (e) => window.seen.push(type + (e.pointerType ? ':' + e.pointerType : '')), true));
  });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const button = (bar) => page.evaluate((name) => {
    const items = [...window.bars[name].querySelectorAll('[data-sortable-item]')].filter((el) => !el.querySelector('[data-sortable-item]'));
    const r = items[0].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, right: r.right };
  }, bar);
  const state = () => page.evaluate(() => ({
    hidden: window.bars.a.closest('.dock-pane-content').hidden,
    parked: !!window.bars.a.closest('.dock-parking'),
    dragging: !!document.querySelector('[data-sortable-dragging]'),
    seen: window.seen.join(' '),
    groups: Object.entries(window.groups).map(([k, v]) => k + ':' + v.map((g) => g.buttons.map((b) => b.command).join('+')).join('|')).join('  '),
  }));
  const from = await button('a');
  await touch('touchStart', from.x, from.y);
  await page.waitForTimeout(750);
  out.held = await state();
  await touch('touchMove', from.x + 12, from.y + 12);
  await page.evaluate(() => document.querySelector('.dock-tab[data-pane="b"]').click());
  await page.waitForTimeout(250);
  out.midDrag = await state();
  const to = await button('b');
  for (let i = 1; i <= 5; i++) await touch('touchMove', from.x + ((to.right - 3 - from.x) * i) / 5, from.y + ((to.y - from.y) * i) / 5);
  await page.waitForTimeout(100);
  out.overB = await state();
  await touch('touchEnd');
  await page.waitForTimeout(400);
  out.dropped = await state();
  await cdp.detach();
  return JSON.stringify(out, null, 1);
}
