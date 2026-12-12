// The built button bar keys and catalog note (#485 D6, D7). Needs harness.mjs running; run it with probe-browsers.mjs.
// SHOTS=<folder> also writes a picture of the catalog.
async (page) => {
  const out = {};
  await page.goto('http://127.0.0.1:4790/#bar');
  await page.waitForFunction(() => window.ready && document.querySelector('[data-sortable-item]'));
  await page.waitForTimeout(300);
  const state = () => page.evaluate(() => {
    const active = document.activeElement;
    const help = document.querySelector('.sortable-help');
    return {
      focus: active === document.body ? 'body' : `${active.getAttribute('data-bb-action')}: ${active.getAttribute('aria-label') || active.textContent.trim()}`,
      hint: !!help?.matches(':popover-open'),
      changes: window.log.filter(([type]) => type === 'change').map(([, type]) => type).join(),
      groups: window.groups.c.map((g) => `${g.label}=${g.buttons.map((b) => b.command).join('+')}`).join('|'),
    };
  });
  const tabTo = async (action) => {
    for (let i = 0; i < 12; i++) {
      if (await page.evaluate((a) => document.activeElement.getAttribute('data-bb-action') === a, action)) return;
      // Tab goes into the bar, and from inside it would leave again.
      await page.keyboard.press((await page.evaluate(() => !!document.activeElement.closest('mp-button-bar'))) ? 'ArrowRight' : 'Tab');
    }
  };
  await tabTo('group-menu');
  out.onGroupName = await state();
  await tabTo('button-menu');
  out.onButton = await state();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  out.deleted = await state();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(200);
  out.groupAsked = await state();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  out.cancelled = await state();

  await page.click('[data-bb-action="add-command"]');
  await page.waitForSelector('[role="option"]');
  await page.waitForTimeout(250);
  out.notes = await page.evaluate(() => [...document.querySelectorAll('[role="option"]')].map((option) => {
    const note = option.querySelector('.button-bar-note');
    return `${option.textContent.replace(/\s+/g, ' ').trim()}${note ? ` [${getComputedStyle(note).color}, ${getComputedStyle(note).fontSize}]` : ''}`;
  }));
  out.overflows = await page.evaluate(() => [...document.querySelectorAll('[role="option"]')].some((option) => option.scrollWidth > option.clientWidth));
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/catalog-${page.context().browser().browserType().name()}.png`, clip: { x: 0, y: 0, width: 520, height: 420 } });
  return JSON.stringify(out, null, 1);
}
