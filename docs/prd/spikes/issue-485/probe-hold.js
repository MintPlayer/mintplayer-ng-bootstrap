// The built hold and ghost (#485 D5, D8): a button dragged onto a background tab, held there, dropped in its pane.
// Needs harness.mjs running. Run it with probe-browsers.mjs.
async (page) => {
  const out = {};
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const open = async (scene) => {
    await page.goto('about:blank');
    await page.goto(`http://127.0.0.1:4790/#${scene}`);
    await page.waitForFunction(() => window.ready && document.querySelector('[data-sortable-item]'));
    await page.waitForTimeout(300);
  };
  const center = (selector) => page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width, height: r.height, right: r.right };
  }, selector);
  const inBar = (name) => `mp-button-bar[aria-label="Bar ${name}"] [data-bb-action="button-menu"]`;
  const state = () => page.evaluate(() => {
    const active = document.activeElement;
    return {
      front: [...document.querySelectorAll('.dock-tab[aria-selected="true"]')].map((tab) => tab.dataset.pane).join(),
      dragging: !!document.querySelector('[data-sortable-dragging]'),
      line: [...document.querySelectorAll('.sortable-indicator')].map((line) => !line.hidden).join(),
      focus: active === document.body ? 'body' : `${active.getAttribute('aria-label') || active.textContent.trim().slice(0, 30)} in ${active.closest('mp-button-bar')?.getAttribute('aria-label') ?? '-'}`,
      activated: window.log.filter(([type]) => type === 'paneactivated').map(([, detail]) => detail.pane ?? detail.paneId ?? JSON.stringify(detail)).join(),
      groups: Object.entries(window.groups).map(([k, v]) => `${k}:${v.map((g) => g.buttons.map((b) => b.command).join('+')).join('|')}`).join('  '),
    };
  });
  const dragToTab = async () => {
    const from = await center(inBar('a'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 10, from.y + 10, { steps: 3 });
    const tab = await center('.dock-tab[data-pane="b"]');
    await page.mouse.move(tab.x, tab.y, { steps: 5 });
    return from;
  };

  await open('tabs');
  await dragToTab();
  await page.waitForTimeout(250);
  out.early = (await state()).front;
  await page.waitForTimeout(600);
  out.held = await state();
  const to = await center(inBar('b'));
  await page.mouse.move(to.right - 3, to.y, { steps: 6 });
  out.over = await state();
  await page.mouse.up();
  await page.waitForTimeout(400);
  out.dropped = await state();

  // Passing over a tab without resting on it changes nothing.
  await open('tabs');
  const from = await dragToTab();
  await page.waitForTimeout(200);
  await page.mouse.move(from.x + 10, from.y + 10, { steps: 5 });
  await page.waitForTimeout(700);
  out.passed = (await state()).front;
  await page.mouse.up();

  // Escape after the hold: nothing moved, and focus is somewhere the user can go on from.
  await open('tabs');
  await dragToTab();
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  out.escape = await state();
  await page.mouse.up();

  // By keyboard, from the pane in front to the one beside it.
  await open('tabs');
  await page.focus(inBar('a'));
  await page.keyboard.press('Alt+PageDown');
  await page.waitForTimeout(400);
  out.keyboard = await state();

  // The ghost: the button's own size and its icon, inside the box.
  await open('bar');
  const item = await center('mp-button-bar [data-bb-action="button-menu"]');
  await page.mouse.move(item.x, item.y);
  await page.mouse.down();
  await page.mouse.move(item.x + 60, item.y + 80, { steps: 4 });
  await page.waitForTimeout(100);
  out.ghost = await page.evaluate(() => {
    const ghost = document.querySelector('.sortable-ghost');
    const size = (el) => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; };
    const box = ghost.getBoundingClientRect();
    const icon = ghost.querySelector('svg').getBoundingClientRect();
    return {
      ghost: size(ghost), copy: size(ghost.firstElementChild), icon: size(ghost.querySelector('svg')),
      centred: Math.abs(icon.left + icon.right - box.left - box.right) < 2 && Math.abs(icon.top + icon.bottom - box.top - box.bottom) < 2,
      opacity: getComputedStyle(ghost.firstElementChild).opacity,
    };
  });
  out.item = `${Math.round(item.width)}x${Math.round(item.height)}`;
  await page.mouse.up();
  out.errors = errors;
  return JSON.stringify(out, null, 1);
}
