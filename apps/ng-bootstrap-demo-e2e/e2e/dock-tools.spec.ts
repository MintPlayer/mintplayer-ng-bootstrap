import { test, expect, Page, Locator } from '@playwright/test';

/**
 * #474: toolbars in trays, tool windows, edge guides and open/close by name,
 * driven through the demo's "Tool windows and toolbars" section (a CAD-like
 * shell) and, for the edge guides, through the main demo above it.
 *
 * Every assertion reads committed DOM (tray membership, `data-*` hooks, the
 * live region) rather than Angular outputs, which an e2e cannot observe.
 */

const cad = (page: Page) => page.getByRole('region', { name: 'Drawing workspace' });
const mainDock = (page: Page) => page.locator('bs-dock-manager').first();
const thumb = (page: Page, title: string) => cad(page).getByRole('button', { name: `Move toolbar: ${title}`, exact: true });
type Recording = HTMLElement & { announced?: string[] };

/**
 * From now on, keep every text the dock's live region shows. The region clears
 * itself once spoken, so reading its current text races it (and loses, in Firefox).
 */
async function recordAnnouncements(dock: Locator): Promise<void> {
  await dock.evaluate((host: Recording) => {
    const region = host.querySelector('[role="status"]')!;
    const announced: string[] = [];
    host.announced = announced;
    new MutationObserver(() => announced.push(region.textContent ?? '')).observe(region, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
}

/** Everything announced since `recordAnnouncements`, one per line. */
const announcement = (dock: Locator) => dock.evaluate((host: Recording) => (host.announced ?? []).join('\n'));
const traySide = (dock: Locator, pane: string) =>
  dock.locator(`.dock-toolbar[data-pane="${pane}"]`).evaluate((el) => el.closest<HTMLElement>('.dock-tray')?.dataset['side'] ?? 'floating');

/** The docked area and the top tray, measured. */
async function dockedRects(dock: Locator): Promise<{ dockedTop: number; dockedHeight: number; trayHeight: number }> {
  return await dock.evaluate((host) => {
    const docked = host.querySelector<HTMLElement>('.dock-docked')!.getBoundingClientRect();
    const tray = host.querySelector<HTMLElement>('.dock-tray--top')!.getBoundingClientRect();
    return { dockedTop: docked.top, dockedHeight: docked.height, trayHeight: tray.height };
  });
}

test.describe('bs-dock-manager — toolbars, tool windows and edge guides (#474)', () => {
  test.describe.configure({ timeout: 60_000 });

  /* The thumbs render disabled on the server and enable once the core is live. */
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/enterprise/dock');
    await expect(thumb(page, 'Standard')).toBeEnabled({ timeout: 15_000 });
    await cad(page).scrollIntoViewIfNeeded();
    await recordAnnouncements(cad(page));
  });

  test('toolbars sit in their trays and the palettes get the tool look', async ({ page }) => {
    const dock = cad(page);
    await expect(dock.locator('.dock-tray--top .dock-toolbar[data-pane="standard"]')).toHaveAttribute('role', 'group');
    await expect(dock.locator('.dock-tray--bottom .dock-toolbar[data-pane="status"]')).toBeVisible();
    await expect(dock.locator('.dock-tray--left')).toHaveAttribute('data-empty', 'true');
    // A docked palette: a caption with its title button and ×, a region body, no tab strip.
    await expect(dock.getByRole('button', { name: 'Move pane: Draw', exact: true })).toBeEnabled();
    await expect(dock.getByRole('button', { name: 'Close Draw', exact: true })).toBeVisible();
    await expect(dock.getByRole('region', { name: 'Draw', exact: true })).toBeVisible();
    await expect(dock.getByRole('tab', { name: 'Draw', exact: true })).toHaveCount(0);
    // The locked drawing has no chrome at all.
    await expect(dock.getByRole('tab', { name: 'Drawing', exact: true })).toHaveCount(0);
    await expect(dock.getByRole('button', { name: /Close Drawing/ })).toHaveCount(0);
  });

  test('the divider beside an auto-sized palette is live: focusable, with a grip, moved by the arrow keys (#493)', async ({ page }) => {
    const dock = cad(page);
    await expect(dock.locator('.splitter-divider[data-inert]')).toHaveCount(0);
    await expect(dock.locator('.splitter-pane[data-size]')).toHaveCount(0);
    const divider = dock.locator('.dock-docked .splitter-divider[tabindex="0"]').first();
    const look = await divider.evaluate((el) => getComputedStyle(el).cursor);
    expect(look).not.toBe('default');
    const draw = dock.getByRole('region', { name: 'Draw', exact: true });
    const before = (await draw.boundingBox())!.width;
    await divider.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await draw.boundingBox())!.width).toBeGreaterThan(before + 1);
  });

  test('a palette docked alone along the left edge starts at its content’s width and resizes (#493, bug 1)', async ({ page }) => {
    const dock = cad(page);
    await dock.getByRole('button', { name: 'Move pane: Modify', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => announcement(dock)).toMatch(/Move mode for pane Modify/);
    await page.keyboard.press('Shift+L');
    const modify = dock.getByRole('region', { name: 'Modify', exact: true });
    await expect(modify).toBeVisible();
    // Fitted for one frame, then a weight like any other: no panel keeps a size, no divider is inert.
    await expect(dock.locator('.splitter-pane[data-size]')).toHaveCount(0);
    await expect(dock.locator('.splitter-divider[data-inert]')).toHaveCount(0);
    const docked = (await dock.locator('.dock-docked').boundingBox())!;
    const start = (await modify.boundingBox())!;
    expect(start.x - docked.x).toBeLessThan(4);
    expect(start.width).toBeLessThan(docked.width / 3);
    // The divider on its right moves it, by pointer. It trades only with Draw beside it, which has little to give,
    // so the palette is narrowed: down to the minimum pane size, about 30px below its content's width.
    const divider = dock.locator('.dock-docked > .dock-split > .splitter > .splitter-panel:nth-child(2) > .splitter-divider');
    const box = (await divider.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 12, box.y + box.height / 2, { steps: 4 });
    await page.mouse.move(box.x + box.width / 2 - 24, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await modify.boundingBox())!.width).toBeLessThan(start.width - 12);
  });

  test('palettes stacked in one column fit inside it, and one too small for its tools scrolls (#493, bug 2)', async ({ page }) => {
    const dock = cad(page);
    // Modify, by keyboard, to the bottom of Draw: a column of two palettes.
    await dock.getByRole('button', { name: 'Move pane: Modify', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => announcement(dock)).toMatch(/Move mode for pane Modify/);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('ArrowRight');
      const last = (await announcement(dock)).split('\n').filter(Boolean).pop() ?? '';
      if (/Bottom/.test(last) && /Draw/.test(last)) break;
    }
    await page.keyboard.press('Enter');
    const modify = dock.getByRole('region', { name: 'Modify', exact: true });
    await expect(modify).toBeVisible();
    await expect(dock.locator('.splitter-pane[data-size]')).toHaveCount(0);
    // A short dock (the demo's surface has a min-height): the column keeps both palettes inside it, and their content scrolls.
    await dock.evaluate((host) => {
      host.style.height = '15rem';
      host.style.minHeight = '15rem';
    });
    const draw = dock.getByRole('region', { name: 'Draw', exact: true });
    await expect
      .poll(async () => {
        const docked = (await dock.locator('.dock-docked').boundingBox())!;
        const boxes = [(await draw.boundingBox())!, (await modify.boundingBox())!];
        return boxes.every((b) => b.y + b.height <= docked.y + docked.height + 1);
      })
      .toBe(true);
    const scrolls = await dock.evaluate((host) =>
      Array.from(host.querySelectorAll<HTMLElement>('.dock-docked .dock-pane-content')).some(
        (el) => getComputedStyle(el).overflowY === 'auto' && el.scrollHeight > el.clientHeight + 1,
      ),
    );
    expect(scrolls).toBe(true);
  });

  test('a palette beside the drawing lays out vertically, a floating one horizontally', async ({ page }) => {
    const dock = cad(page);
    await expect(dock.getByRole('group', { name: 'Draw tools' })).toHaveClass(/cad-palette--vertical/);
    await expect(dock.getByRole('group', { name: 'Modify tools' })).not.toHaveClass(/cad-palette--vertical/);
  });

  test('an auto-sized palette window fits its content with no scrollbar', async ({ page }) => {
    const dock = cad(page);
    const window = dock.getByRole('dialog', { name: 'Modify' });
    await expect(window).toHaveAttribute('data-auto-width', 'true');
    await expect(window).toHaveAttribute('data-auto-height', 'true');
    const fits = async () =>
      await window.evaluate((el) =>
        Array.from(el.querySelectorAll<HTMLElement>('.dock-floating__stack, [data-dock-pane-body]')).every(
          (node) => node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1,
        ),
      );
    expect(await fits()).toBe(true);
    // And in the dark theme, whose borders and fonts are the same size.
    await page.evaluate(() => document.documentElement.setAttribute('data-bs-theme', 'dark'));
    expect(await fits()).toBe(true);
  });

  test('an auto-sized palette window taller than the dock stays inside it, and its content scrolls (#492)', async ({ page }) => {
    const dock = cad(page);
    const window = dock.getByRole('dialog', { name: 'Modify' });
    await expect(window).toHaveAttribute('data-auto-height', 'true');
    // A dock shorter than the palette (the demo's surface has a min-height): the window stops at the dock's height.
    await dock.evaluate((host) => {
      host.style.height = '3rem';
      host.style.minHeight = '3rem';
    });
    const content = window.locator('.dock-pane-content');
    await expect
      .poll(async () => {
        const outer = (await dock.boundingBox())!;
        const box = (await window.boundingBox())!;
        const inner = (await content.boundingBox())!;
        return box.y + box.height <= outer.y + outer.height + 1 && inner.y + inner.height <= box.y + box.height + 1;
      })
      .toBe(true);
    // The pane holds what does not fit, and scrolls to it: the end of the last tool can be reached. (The pane is
    // shorter than one tool here, so only its lower part shows.)
    expect(await content.evaluate((el) => getComputedStyle(el).overflowY === 'auto' && el.scrollHeight > el.clientHeight + 1)).toBe(true);
    await content.evaluate((el) => (el.scrollTop = el.scrollHeight));
    const last = (await dock.getByRole('group', { name: 'Modify tools' }).getByRole('button').last().boundingBox())!;
    const shown = (await content.boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(shown.y + shown.height + 1);
    expect(last.y + last.height).toBeGreaterThan(shown.y);
  });

  test('a palette moved below another inside a window sized by its content keeps the window whole (#492)', async ({ page }) => {
    const dock = cad(page);
    // Draw, by pointer, onto the middle of Modify's window as a tab: a window sized by its content that holds two
    // palettes. (Move mode offers docked stacks only, so the keyboard cannot put a pane into a floating window.)
    await dock.getByRole('button', { name: 'Move pane: Draw', exact: true }).hover();
    await page.mouse.down();
    const modify = (await dock.getByRole('region', { name: 'Modify', exact: true }).boundingBox())!;
    await page.mouse.move(modify.x + modify.width / 2, modify.y + modify.height / 2, { steps: 10 });
    const center = dock.getByRole('button', { name: 'Dock to center', exact: true });
    await expect(center).toBeVisible();
    const target = (await center.boundingBox())!;
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 4 });
    await page.mouse.up();
    const tabbed = dock.locator('.dock-floating').filter({ has: page.getByRole('tab', { name: 'Modify', exact: true }) });
    await expect(tabbed.getByRole('tab', { name: 'Draw', exact: true })).toBeVisible();
    await expect(tabbed).toHaveAttribute('data-auto-height', 'true');
    const before = (await tabbed.boundingBox())!;
    // Then M, B on Draw's tab: below Modify, in the same window. Its splitter shares out the window's space.
    await tabbed.getByRole('tab', { name: 'Draw', exact: true }).focus();
    await page.keyboard.press('m');
    await page.keyboard.press('b');
    const window = dock.locator('.dock-floating').filter({ has: page.getByRole('region', { name: 'Draw', exact: true }) });
    const regions = [window.getByRole('region', { name: 'Modify', exact: true }), window.getByRole('region', { name: 'Draw', exact: true })];
    await expect(regions[1]).toBeVisible();
    // Instead of collapsing to its chrome, the window gets a size of its own: its width, and its height grown by the
    // stack it split, so each palette keeps the room it had. A stored size obeys the floor of a window whose chrome
    // works, 160 × 120, and these palettes are narrower than that.
    expect(await window.evaluate((el) => el.hasAttribute('data-auto-width') || el.hasAttribute('data-auto-height'))).toBe(false);
    const after = (await window.boundingBox())!;
    expect(Math.abs(after.width - Math.max(before.width, 160))).toBeLessThanOrEqual(2);
    expect(after.height).toBeGreaterThan(before.height + 30);
    for (const region of regions) {
      const box = (await region.boundingBox())!;
      expect(box.height).toBeGreaterThan(30);
      expect(box.y + box.height).toBeLessThanOrEqual(after.y + after.height + 1);
    }
  });

  test('keyboard: a toolbar moves tray by tray, Escape puts it back', async ({ page }) => {
    const dock = cad(page);
    await thumb(page, 'Standard').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => announcement(dock)).toMatch(/Move mode for toolbar Standard/);

    await page.keyboard.press('l');
    await expect.poll(() => traySide(dock, 'standard')).toBe('left');
    await expect(dock.locator('.dock-toolbar[data-pane="standard"]')).toHaveAttribute('data-orientation', 'vertical');

    await page.keyboard.press('b');
    await expect.poll(() => traySide(dock, 'standard')).toBe('bottom');
    // Along the row: in front of the status bar.
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => announcement(dock)).toMatch(/Toolbar Standard: bottom tray, row 1, position 1 of 2/);

    await page.keyboard.press('Escape');
    await expect.poll(() => traySide(dock, 'standard')).toBe('top');
    await expect.poll(() => announcement(dock)).toMatch(/Move cancelled/);
    await expect(thumb(page, 'Standard')).toBeFocused();
  });

  test('keyboard: F floats a toolbar and a double-click on its caption docks it back', async ({ page }) => {
    const dock = cad(page);
    await thumb(page, 'Standard').focus();
    await page.keyboard.press('m');
    await page.keyboard.press('f');
    const window = dock.locator('.dock-floating[data-kind="toolbar"]');
    await expect(window).toHaveCount(1);
    await expect(dock.locator('.dock-tray--top')).toHaveAttribute('data-empty', 'true');

    await window.locator('.dock-floating__chrome').dblclick();
    await expect(window).toHaveCount(0);
    await expect.poll(() => traySide(dock, 'standard')).toBe('top');
  });

  test('pointer: dragging a thumb onto the bottom row docks the toolbar there', async ({ page }) => {
    const dock = cad(page);
    const from = (await thumb(page, 'Standard').boundingBox())!;
    const status = (await dock.locator('.dock-toolbar[data-pane="status"]').boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 40, { steps: 5 });
    await page.mouse.move(status.x + status.width - 4, status.y + status.height / 2, { steps: 10 });
    await page.mouse.up();
    await expect.poll(() => traySide(dock, 'standard')).toBe('bottom');
    await expect(dock.locator('.dock-tray--top')).toHaveAttribute('data-empty', 'true');
  });

  test('pointer: a tray opens up while a toolbar is dragged over it, and closes when it leaves', async ({ page }) => {
    const dock = cad(page);
    const box = (await dock.boundingBox())!;
    const from = (await thumb(page, 'Standard').boundingBox())!;
    const leftTray = dock.locator('.dock-tray--left');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + 200, { steps: 10 });
    await expect(dock.locator('.dock-floating[data-kind="toolbar"]')).toHaveCount(1);
    // In the band along the empty left edge: the toolbar docks there before the drop.
    await page.mouse.move(box.x + 8, box.y + 200, { steps: 10 });
    await expect.poll(() => traySide(dock, 'standard')).toBe('left');
    await expect(leftTray).not.toHaveAttribute('data-empty', 'true');
    // As wide as the vertical toolbar, not a line.
    expect((await leftTray.boundingBox())!.width).toBeGreaterThan(40);
    await expect(dock.locator('.dock-floating[data-kind="toolbar"]')).toHaveCount(0);

    // Out again: a window once more, the tray closed, nothing announced as docked.
    await page.mouse.move(box.x + 300, box.y + 200, { steps: 10 });
    await expect(dock.locator('.dock-floating[data-kind="toolbar"]')).toHaveCount(1);
    await expect(leftTray).toHaveAttribute('data-empty', 'true');
    await page.mouse.up();
    await expect.poll(() => traySide(dock, 'standard')).toBe('floating');
    expect(await announcement(dock)).not.toMatch(/moved to the/);
  });

  test('a toolbar window fits its toolbar: no minimum size, and only its width resizes', async ({ page }) => {
    const dock = cad(page);
    await thumb(page, 'Status bar').focus();
    await page.keyboard.press('m');
    await page.keyboard.press('f');
    const window = dock.locator('.dock-floating[data-kind="toolbar"]');
    await expect(window).toHaveCount(1);
    // As tall as its caption and its toolbar: no 120px floor.
    const sizes = await window.evaluate((el) => ({
      window: el.getBoundingClientRect().height,
      parts: Array.from(el.children)
        .filter((child) => !child.classList.contains('dock-floating__resizer'))
        .reduce((sum, child) => sum + child.getBoundingClientRect().height, 0),
    }));
    expect(sizes.window).toBeLessThanOrEqual(sizes.parts + 2);
    await expect(window.locator('.dock-floating__resizer')).toHaveCount(2);
    await expect(window.locator('.dock-floating__resizer--top, .dock-floating__resizer--bottom')).toHaveCount(0);

    // Narrowed by its right edge: down to its toolbar's minimum, far below a window's 192px.
    const right = (await window.locator('.dock-floating__resizer--right').boundingBox())!;
    await page.mouse.move(right.x + right.width / 2, right.y + right.height / 2);
    await page.mouse.down();
    await page.mouse.move(right.x - 400, right.y + right.height / 2, { steps: 8 });
    await page.mouse.up();
    const narrowed = await window.evaluate((el) => ({ width: el.getBoundingClientRect().width, min: parseFloat(getComputedStyle(el).minWidth) }));
    expect(narrowed.width).toBeLessThan(120);
    expect(Math.abs(narrowed.width - narrowed.min)).toBeLessThanOrEqual(1);
  });

  test('a full top row shrinks its toolbar and leaves the docked area where it was', async ({ page }) => {
    const dock = cad(page);
    const before = await dockedRects(dock);
    await dock.evaluate((el: HTMLElement) => {
      el.style.width = '320px';
    });
    // #483 Q15: the toolbar's button bar gets the toolbar's width and moves the rest into More.
    const more = dock.getByRole('toolbar', { name: 'Standard commands' }).getByRole('button', { name: 'More', exact: true });
    await expect(more).toBeVisible();
    const toolbar = (await dock.locator('.dock-toolbar[data-pane="standard"]').boundingBox())!;
    const moreBox = (await more.boundingBox())!;
    expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(toolbar.x + toolbar.width + 1);
    const after = await dockedRects(dock);
    expect(after.trayHeight).toBeCloseTo(before.trayHeight, 0);
    expect(after.dockedTop).toBeCloseTo(before.dockedTop, 0);
    expect(after.dockedHeight).toBeCloseTo(before.dockedHeight, 0);
  });

  test('the Windows toggles close a palette and reopen it where it stood', async ({ page }) => {
    const dock = cad(page);
    const toggle = page.getByRole('group', { name: 'Windows' }).getByRole('button', { name: 'Draw', exact: true });
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const docked = await dock.getByRole('region', { name: 'Draw', exact: true }).boundingBox();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(dock.getByRole('region', { name: 'Draw', exact: true })).toHaveCount(0);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const reopened = await dock.getByRole('region', { name: 'Draw', exact: true }).boundingBox();
    expect(reopened!.x).toBeCloseTo(docked!.x, 0);
  });

  test('the × on a palette closes it and announces it', async ({ page }) => {
    const dock = cad(page);
    await dock.getByRole('button', { name: 'Close Modify', exact: true }).click();
    await expect(dock.getByRole('dialog', { name: 'Modify' })).toHaveCount(0);
    await expect.poll(() => announcement(dock)).toMatch(/Closed Modify\./);
    await expect(page.getByRole('group', { name: 'Windows' }).getByRole('button', { name: 'Modify', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});

test.describe('bs-dock-manager — edge guides (#474 D17)', () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/enterprise/dock');
    await expect(mainDock(page).getByRole('tab', { name: 'Panel 2', exact: true })).toBeEnabled({ timeout: 15_000 });
    await recordAnnouncements(mainDock(page));
  });

  test('Shift+L in move mode docks a pane along the whole left edge', async ({ page }) => {
    const dock = mainDock(page);
    await dock.getByRole('tab', { name: 'Panel 3', exact: true }).focus();
    await page.keyboard.press('m');
    await expect.poll(() => announcement(dock)).toMatch(/Move mode for pane Panel 3/);
    await page.keyboard.press('Shift+L');
    await expect.poll(() => announcement(dock)).toMatch(/Pane Panel 3 docked along the left edge/);
    // The root is now a horizontal split whose first child holds Panel 3, spanning the whole height.
    const spans = await dock.evaluate((host) => {
      const docked = host.querySelector<HTMLElement>('.dock-docked')!.getBoundingClientRect();
      const tab = Array.from(host.querySelectorAll<HTMLElement>('.dock-docked [role="tab"]')).find((t) => t.textContent?.trim() === 'Panel 3');
      const stack = tab?.closest<HTMLElement>('.dock-stack')?.getBoundingClientRect();
      return !!stack && Math.abs(stack.left - docked.left) <= 1 && Math.abs(stack.height - docked.height) <= 2;
    });
    expect(spans).toBe(true);
  });

  test('the guides show while a tab is dragged and hide after the drop', async ({ page }) => {
    const dock = mainDock(page);
    const guides = dock.locator('.dock-edge-guides');
    await expect(guides).toHaveAttribute('data-visible', 'false');
    const tab = (await dock.getByRole('tab', { name: 'Panel 2', exact: true }).boundingBox())!;
    await page.mouse.move(tab.x + tab.width / 2, tab.y + tab.height / 2);
    await page.mouse.down();
    await page.mouse.move(tab.x + 80, tab.y + 120, { steps: 8 });
    await expect(guides).toHaveAttribute('data-visible', 'true');
    await expect(dock.getByRole('button', { name: 'Dock along the left edge' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(guides).toHaveAttribute('data-visible', 'false');
  });

  // #486: the app hears about a press on a caption. Back is how the page shows it: the press is a step.
  test('a press on the caption of a floating window uses its pane, and dragging that window does not', async ({ page }) => {
    const back = page.getByRole('button', { name: 'Back', exact: true });
    const caption = mainDock(page).getByRole('button', { name: 'Move pane: Panel 5', exact: true });
    const panel = (name: string) => mainDock(page).getByRole('tab', { name, exact: true });
    await panel('Panel 2').click();
    await caption.hover();
    const before = (await caption.boundingBox())!;
    await page.mouse.down();
    // Up to a corner of the pane below: in its middle stand the buttons that would dock the window.
    await page.mouse.move(before.x + before.width / 2 - 120, before.y + before.height / 2 - 60, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => Math.round((await caption.boundingBox())!.x - before.x)).toBe(-120);
    // Had the drag been a step, Back would lead to Panel 2.
    await back.click();
    await expect(panel('Panel 1')).toHaveAttribute('aria-selected', 'true');
    await expect(back).toHaveAttribute('aria-disabled', 'true');

    await caption.click();
    await expect(back).toHaveAttribute('aria-disabled', 'false');
  });
});
