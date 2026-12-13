// S4, again (#485 D9): does a reconciled auto-sized window ever PAINT off the screen? `requestAnimationFrame` runs
// before ResizeObserver, which runs before the paint, so what a frame callback reads may never be shown. A message
// posted from the callback arrives after the paint, and Chromium reports what moved between two paints as layout shifts.
// The message can report too much, not too little: a render may come between the paint and the message.
// Needs harness.mjs running; run it with probe-browsers.mjs.
async (page) => {
  const out = {};
  await page.addInitScript(() => {
    window.seen = [];
    window.shifts = [];
    const read = (phase) => {
      const el = document.querySelector('.dock-floating');
      const value = el ? `${phase} ${Math.round(el.getBoundingClientRect().left)}` : null;
      if (value && window.seen.at(-1) !== value) window.seen.push(value);
    };
    const channel = new MessageChannel();
    channel.port1.onmessage = () => read('painted');
    const tick = () => {
      read('frame');
      channel.port2.postMessage(0);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    try {
      new PerformanceObserver((list) => list.getEntries().forEach((entry) => entry.sources.forEach((s) => window.shifts.push(`${s.node?.className ?? '?'}: ${Math.round(s.previousRect.x)} -> ${Math.round(s.currentRect.x)}`)))).observe({ type: 'layout-shift', buffered: true });
    } catch {
      window.shifts.push('not supported');
    }
  });
  for (const scene of ['reconcile-fixed', 'reconcile-wrapping', 'reconcile-bar', 'reconcile-row']) {
    await page.goto('about:blank');
    await page.goto(`http://127.0.0.1:4790/#${scene}`);
    await page.waitForFunction(() => window.ready && document.querySelector('.dock-floating'));
    await page.waitForTimeout(400);
    out[scene] = await page.evaluate(() => ({ seen: window.seen.filter((s, i, all) => all.indexOf(s) === i).join(', '), shifts: window.shifts.filter((s) => !s.startsWith('not')).join(', ') }));
  }
  return JSON.stringify(out, null, 1);
}
