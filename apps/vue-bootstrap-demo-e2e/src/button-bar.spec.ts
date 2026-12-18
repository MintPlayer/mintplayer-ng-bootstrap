import { test, expect, Page, Locator } from '@playwright/test';

/**
 * #483: the Button bar demo page. The bars render from the page's own state (the groups go through
 * `applyButtonBarChange`), so every assertion reads the committed DOM: the toolbar's buttons, its
 * menus in the body overlay, the page's "Last command" line, and the page announcer. The same file
 * runs in the ng, React and Vue demos.
 */

const bar = (page: Page, name: string) => page.getByRole('toolbar', { name, exact: true });
const button = (scope: Locator, name: string) => scope.getByRole('button', { name, exact: true });
const group = (scope: Locator, name: string) => scope.getByRole('group', { name, exact: true });
/** The open menu: a closed one is kept, but `hidden`, so out of the accessibility tree. */
const menu = (page: Page) => page.getByRole('menu');
const announced = (page: Page, text: string) => page.locator('[data-mp-page-announcer]', { hasText: text });

test.describe('button bar (#483)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/advanced/button-bar');
    // role="toolbar" is written only once the bar is live.
    await expect(bar(page, 'Formatting')).toBeVisible({ timeout: 15_000 });
  });

  test('one tab stop, and the arrow keys rove over the buttons', async ({ page }) => {
    const formatting = bar(page, 'Formatting');
    const stops = formatting.locator('[tabindex="0"]');
    await expect(stops).toHaveCount(1);
    await expect(stops).toHaveAccessibleName('New');
    await stops.focus();
    await page.keyboard.press('ArrowRight');
    await expect(button(formatting, 'Open')).toBeFocused();
    await page.keyboard.press('End');
    await expect(button(formatting, 'Underline')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(button(formatting, 'New')).toBeFocused();
    await expect(button(formatting, 'Bold')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a narrow bar moves buttons into More by priority; a toggle there keeps the menu open', async ({ page }) => {
    await page.setViewportSize({ width: 560, height: 900 });
    const formatting = bar(page, 'Formatting');
    const more = button(formatting, 'More');
    await expect(more).toBeVisible();
    // Save has priority 1: the last to go. New has none: among the first.
    await expect(button(formatting, 'Save')).toBeVisible();
    await expect(button(formatting, 'New')).toHaveCount(0);

    await more.click();
    await expect(menu(page)).toBeVisible();
    await expect(menu(page).getByRole('menuitem', { name: 'New', exact: true })).toBeVisible();
    const italic = menu(page).getByRole('menuitemcheckbox', { name: 'Italic', exact: true });
    await expect(italic).toHaveAttribute('aria-checked', 'false');
    await italic.click();
    await expect(italic).toHaveAttribute('aria-checked', 'true');
    await expect(menu(page)).toBeVisible();
    await expect(page.getByTestId('last-command')).toHaveText('Last command: Italic');

    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
    await expect(more).toBeFocused();
  });

  test('focus moves to More when its button does', async ({ page }) => {
    const formatting = bar(page, 'Formatting');
    await button(formatting, 'New').focus();
    await page.setViewportSize({ width: 560, height: 900 });
    await expect(button(formatting, 'New')).toHaveCount(0);
    await expect(button(formatting, 'More')).toBeFocused();
  });

  test('on a phone the bar is one row with More, and the command picker takes the screen width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const formatting = bar(page, 'Formatting');
    await expect(button(formatting, 'More')).toBeVisible();
    const barBox = (await formatting.boundingBox())!;
    const moreBox = (await button(formatting, 'More').boundingBox())!;
    expect(barBox.height).toBeLessThan(moreBox.height * 1.5);
    expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(390);

    await page.getByTestId('customize').click();
    await button(bar(page, 'Standard'), 'Add a command to Edit').click();
    const picker = (await page.getByRole('dialog', { name: 'Add a command to Edit' }).boundingBox())!;
    expect(picker.width).toBeGreaterThanOrEqual(390 - 2 * 8 - 1);
    expect(picker.x).toBeGreaterThanOrEqual(0);
    expect(picker.x + picker.width).toBeLessThanOrEqual(390);
  });

  test('wrap takes more lines and never shows More', async ({ page }) => {
    await page.setViewportSize({ width: 560, height: 900 });
    const wrapped = bar(page, 'Wrapped');
    await expect(button(wrapped, 'More')).toHaveCount(0);
    await expect(button(wrapped, 'New')).toBeVisible();
    await expect(button(wrapped, 'Underline')).toBeVisible();

    // Every line starts at the bar's own edge, whether or not a new group starts there.
    const lines = () =>
      wrapped.evaluate((element) => {
        const edge = element.getBoundingClientRect().left;
        const byTop = new Map<number, number>();
        [...element.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).map((box) => byTop.set(Math.round(box.top), Math.min(byTop.get(Math.round(box.top)) ?? Infinity, box.left - edge)));
        return [...byTop.values()].map((left) => Math.abs(Math.round(left * 10) / 10));
      });
    await expect.poll(async () => (await lines()).length).toBeGreaterThan(1);
    expect([...new Set(await lines())]).toEqual([0]);
  });

  test('the padding set on the bar reaches its buttons and the counting of More', async ({ page }) => {
    await page.setViewportSize({ width: 560, height: 900 });
    const formatting = bar(page, 'Formatting');
    await expect(button(formatting, 'More')).toBeVisible();
    const before = await formatting.getByRole('button').count();
    await formatting.evaluate((element) => element.style.setProperty('--mp-button-bar-btn-padding-x', '0.125rem'));
    await expect.poll(() => formatting.getByRole('button').count()).toBeGreaterThan(before);
    const [inner, last] = [(await formatting.boundingBox())!, (await formatting.getByRole('button').last().boundingBox())!];
    expect(last.x + last.width).toBeLessThanOrEqual(inner.x + inner.width + 0.5);
  });

  /** Every button's box within `of`, in whole pixels, and its outer corners that are round. */
  const layout = (of: Locator) =>
    of.evaluate((element) => {
      const outer = element.getBoundingClientRect();
      const buttons = [...element.querySelectorAll<HTMLElement>('[role="toolbar"] button')].map((b) => {
        const box = b.getBoundingClientRect();
        const style = getComputedStyle(b);
        const round = (corner: string) => parseFloat(corner) > 0;
        return {
          name: b.getAttribute('aria-label'),
          left: Math.round(box.left - outer.left),
          top: Math.round(box.top - outer.top),
          outside: box.left < outer.left - 0.5 || box.top < outer.top - 0.5 || box.right > outer.right + 0.5 || box.bottom > outer.bottom + 0.5,
          corners: [
            round(style.borderTopLeftRadius) && 'top left',
            round(style.borderTopRightRadius) && 'top right',
            round(style.borderBottomLeftRadius) && 'bottom left',
            round(style.borderBottomRightRadius) && 'bottom right',
          ].filter((corner) => !!corner),
        };
      });
      const starts = (key: 'left' | 'top') => [...new Set(buttons.map((b) => b[key]))].sort((a, b) => a - b);
      return { count: buttons.length, outside: buttons.filter((b) => b.outside).map((b) => b.name), lefts: starts('left'), tops: starts('top'), corners: buttons.flatMap((b) => b.corners.map((corner) => `${b.name}: ${corner}`)) };
    });

  test('a group wider than the bar wraps its own buttons into a grid', async ({ page }) => {
    const box = page.getByTestId('tool-window');
    await expect(bar(page, 'Drawing').getByRole('button')).toHaveCount(16);
    // Four columns of buttons in 202px, joined: only the corners of the whole block are round.
    await expect.poll(() => layout(box)).toMatchObject({
      count: 16,
      outside: [],
      corners: ['Select: top left', 'Rectangle: top right', 'Rotate: bottom left', 'Trim: bottom right'],
    });
    const { lefts, tops } = await layout(box);
    expect(lefts).toHaveLength(4);
    expect(tops).toHaveLength(4);
    // One tab stop still, and the arrows follow the order of the buttons over the lines.
    await button(bar(page, 'Drawing'), 'Rectangle').focus();
    await page.keyboard.press('ArrowRight');
    await expect(button(bar(page, 'Drawing'), 'Circle')).toBeFocused();
  });

  test('stacked groups each start a line at the same edge, six buttons on each', async ({ page }) => {
    const box = page.getByTestId('tool-window-stacked');
    const modify = bar(page, 'Modify');
    await expect(modify.getByRole('button')).toHaveCount(31);
    await expect(button(modify, 'More')).toHaveCount(0);
    // Four round corners for each of the three groups.
    await expect.poll(async () => (await layout(box)).corners.length).toBe(12);
    const { outside, lefts, tops } = await layout(box);
    expect(outside).toEqual([]);
    expect(lefts).toHaveLength(6);
    expect(lefts[0]).toBe(0);
    // Groups of 11, 16 and 4 buttons: two, three and one lines.
    expect(tops).toHaveLength(6);

    // The rules between them take the width of the bar.
    const rules = await modify.locator('.button-bar-separator').evaluateAll((all) => all.map((rule) => Math.round(rule.getBoundingClientRect().width)));
    expect(rules).toEqual([202, 202]);
  });

  test('a vertical group taller than the bar wraps into columns', async ({ page }) => {
    const box = page.getByTestId('tool-window-vertical');
    await expect.poll(async () => (await layout(box)).corners.length).toBe(4);
    const { count, outside, lefts, tops } = await layout(box);
    expect(count).toBe(16);
    expect(outside).toEqual([]);
    expect(lefts.length).toBeGreaterThan(1);
    expect(lefts.length * tops.length).toBeGreaterThanOrEqual(16);
    expect((lefts.length - 1) * tops.length).toBeLessThan(16);
  });

  test('a command shows its title as the tooltip, else its label when only the icon shows', async ({ page }) => {
    const drawing = bar(page, 'Drawing');
    await expect(button(drawing, 'Line')).toHaveAttribute('title', 'Line (L)');
    await expect(button(drawing, 'Arc')).toHaveAttribute('title', 'Arc');
    const formatting = bar(page, 'Formatting');
    await expect(button(formatting, 'Save')).toHaveAttribute('title', 'Save (Ctrl+S)');
    await expect(button(formatting, 'New')).not.toHaveAttribute('title');
  });

  test.describe('flyouts and folding groups', () => {
    const last = (page: Page) => page.getByTestId('last-command');

    test('a press runs the first command; a right click lists them all, inside the window', async ({ page }) => {
      const tools = bar(page, 'Tools');
      const line = button(tools, 'Line');
      await expect(line).toHaveAttribute('aria-haspopup', 'menu');
      await line.click();
      await expect(last(page)).toHaveText('Last command: Line');
      await expect(menu(page)).toHaveCount(0);

      await line.click({ button: 'right' });
      await expect(menu(page)).toHaveAccessibleName('Line and more');
      await expect(menu(page).getByRole('menuitem')).toHaveText([/Line/, /Polyline/, /Spline/]);
      const box = (await menu(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(1280);
      await menu(page).getByRole('menuitem', { name: 'Spline' }).click();
      await expect(last(page)).toHaveText('Last command: Spline');
      await expect(menu(page)).toHaveCount(0);
      // The choice does not change what a press does.
      await line.click();
      await expect(last(page)).toHaveText('Last command: Line');
    });

    test('by keyboard: the down arrow opens the list, Escape returns to the button', async ({ page }) => {
      const line = button(bar(page, 'Tools'), 'Line');
      await line.focus();
      await page.keyboard.press('ArrowDown');
      await expect(menu(page).getByRole('menuitem', { name: 'Line', exact: true })).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(last(page)).toHaveText('Last command: Polyline');
      await line.focus();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Escape');
      await expect(menu(page)).toHaveCount(0);
      await expect(line).toBeFocused();
    });

    test('a group folds under its name, and its buttons leave the bar', async ({ page }) => {
      const tools = bar(page, 'Tools');
      const view = button(tools, 'View');
      await expect(view).toHaveAttribute('aria-expanded', 'false');
      await expect(button(tools, 'Pan')).toHaveCount(0);
      await view.click();
      await expect(view).toHaveAttribute('aria-expanded', 'true');
      await expect(button(tools, 'Pan')).toBeVisible();
      await page.keyboard.press('ArrowRight');
      await expect(button(tools, 'Zoom to fit')).toBeFocused();
      await view.click();
      await expect(button(tools, 'Pan')).toHaveCount(0);
      await expect(view).toBeFocused();
    });

    test('in customize mode a button becomes a flyout, others move into it, and it comes apart', async ({ page }) => {
      await page.getByTestId('customize-flyouts').click();
      const tools = bar(page, 'Tools');
      await button(tools, 'Rectangle').click();
      await menu(page).getByRole('menuitem', { name: 'Make a flyout of it' }).click();
      const flyout = group(tools, 'Rectangle and more');
      await expect(button(flyout, 'Rectangle and more')).toBeFocused();

      await button(tools, 'Text').click();
      await menu(page).getByRole('menuitem', { name: 'Move to Rectangle and more' }).click();
      await expect(button(flyout, 'Text')).toBeFocused();

      await button(tools, 'Done').click();
      await button(tools, 'Rectangle').click({ button: 'right' });
      await expect(menu(page).getByRole('menuitem')).toHaveText([/Rectangle/, /Text/]);
      await page.keyboard.press('Escape');

      await page.getByTestId('customize-flyouts').click();
      await button(flyout, 'Rectangle and more').click();
      await menu(page).getByRole('menuitem', { name: 'Take the flyout apart' }).click();
      await expect(flyout).toHaveCount(0);
      await expect(button(tools, 'Rectangle')).toBeFocused();
      await expect(button(tools, 'Text')).toBeVisible();
    });

    test('a button is dragged into a flyout', async ({ page }) => {
      await page.getByTestId('customize-flyouts').click();
      const tools = bar(page, 'Tools');
      const from = button(tools, 'Rectangle');
      await from.scrollIntoViewIfNeeded();
      const into = button(group(tools, 'Circle and more'), 'Arc');
      const [a, b] = [(await from.boundingBox())!, (await into.boundingBox())!];
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2, { steps: 4 });
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
      await page.mouse.up();
      await expect(button(group(tools, 'Circle and more'), 'Rectangle')).toBeVisible();
    });

    test('a flyout moves as one: by key past every flyout, with the focus, and by drag beside another', async ({ page }) => {
      await page.getByTestId('customize-flyouts').click();
      const tools = bar(page, 'Tools');
      const line = button(group(tools, 'Line and more'), 'Line and more');
      await line.focus();
      // Twice: with the focus on a button inside it, the second press would take that button out.
      for (const name of ['Modify', 'View']) {
        await page.keyboard.press('Alt+PageDown');
        await expect(button(group(group(tools, name), 'Line and more'), 'Line and more')).toBeFocused();
      }
      await expect(group(tools, 'Line and more').locator('[data-bb-action="button-menu"]')).toHaveCount(3);

      const circle = button(group(tools, 'Circle and more'), 'Circle and more');
      await circle.scrollIntoViewIfNeeded();
      const into = button(group(tools, 'Trim and more'), 'Break');
      const [a, b] = [(await circle.boundingBox())!, (await into.boundingBox())!];
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2, { steps: 4 });
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
      await page.mouse.up();
      await expect(group(group(tools, 'Modify'), 'Circle and more')).toBeVisible();
      await expect(group(group(tools, 'Trim and more'), 'Circle and more')).toHaveCount(0);
    });
  });

  test.describe('customize mode', () => {
    test.beforeEach(async ({ page }) => {
      await page.getByTestId('customize').click();
      await expect(bar(page, 'Standard')).toHaveAttribute('data-mode', 'customize');
      await expect(bar(page, 'Review')).toHaveAttribute('data-mode', 'customize');
    });

    test('adds a command from the picker, then removes it', async ({ page }) => {
      const standard = bar(page, 'Standard');
      await button(standard, 'Add a command to Format').click();
      const picker = page.getByRole('dialog', { name: 'Add a command to Format' });
      await expect(picker).toBeVisible();
      await picker.getByRole('combobox', { name: 'Filter commands' }).fill('comm');
      // By its name: the icon beside it is hidden from the accessibility tree.
      await expect(picker.getByRole('option')).toHaveCount(1);
      await expect(picker.getByRole('option')).toHaveAccessibleName('Comment');
      await page.keyboard.press('Enter');
      await expect(button(group(standard, 'Format'), 'Comment')).toBeVisible();
      await expect(announced(page, 'Comment added to Format.')).toHaveCount(1);

      await button(group(standard, 'Format'), 'Comment').click();
      await menu(page).getByRole('menuitem', { name: 'Remove', exact: true }).click();
      await expect(button(group(standard, 'Format'), 'Comment')).toHaveCount(0);
    });

    test('"Move to…" puts a button into a group of the other bar', async ({ page }) => {
      const standard = bar(page, 'Standard');
      const review = bar(page, 'Review');
      await button(review, 'Find').click();
      await menu(page).getByRole('menuitem', { name: /^Move to Edit/ }).click();
      await expect(button(group(standard, 'Edit'), 'Find')).toBeVisible();
      await expect(button(review, 'Find')).toHaveCount(0);
    });

    test('adds a group, and moves it to the other bar with its focus', async ({ page }) => {
      const standard = bar(page, 'Standard');
      const review = bar(page, 'Review');
      await button(standard, 'Add group').click();
      const name = standard.getByRole('textbox', { name: 'Group name' });
      await expect(name).toBeFocused();
      await name.fill('Mine');
      await name.press('Enter');
      await expect(group(standard, 'Mine')).toBeVisible();
      await expect(button(standard, 'Mine')).toBeFocused();

      await page.keyboard.press('Alt+PageDown');
      await expect(group(review, 'Mine')).toBeVisible();
      await expect(group(standard, 'Mine')).toHaveCount(0);
      await expect(button(review, 'Mine')).toBeFocused();
    });

    test('rename refuses an empty name, then renames the group', async ({ page }) => {
      const standard = bar(page, 'Standard');
      await button(standard, 'File').click();
      await menu(page).getByRole('menuitem', { name: 'Rename', exact: true }).click();
      const name = standard.getByRole('textbox', { name: 'Group name' });
      await expect(name).toBeFocused();
      await name.fill('');
      await name.press('Enter');
      await expect(name).toHaveAttribute('aria-invalid', 'true');
      await expect(standard.getByText('A group needs a name.')).toBeVisible();
      await name.fill('Document');
      await name.press('Enter');
      await expect(group(standard, 'Document')).toBeVisible();
      await expect(group(standard, 'File')).toHaveCount(0);
    });

    test('the move keys show beside the bar for the keyboard only, as the text a button is described by', async ({ page }) => {
      const standard = bar(page, 'Standard');
      // Beside the toolbar, not in it; every bar has its own, and only the open one is visible.
      const hint = page.getByText("Press Enter for this item's options").filter({ visible: true });
      await button(group(standard, 'File'), 'New').click();
      await page.keyboard.press('Escape');
      await button(group(standard, 'File'), 'New').focus();
      await page.keyboard.press('ArrowRight');
      await expect(button(group(standard, 'File'), 'Open')).toBeFocused();
      await expect(hint).toHaveCount(1);
      await expect(button(group(standard, 'File'), 'Open')).toHaveAccessibleDescription(/Alt with an arrow key moves it/);
      await page.keyboard.press('Escape');
      await expect(hint).toHaveCount(0);
      await page.keyboard.press('ArrowRight');
      await expect(hint).toHaveCount(0);
    });

    test('focus follows a button moved by keyboard, and goes to the next one after a removal', async ({ page }) => {
      const standard = bar(page, 'Standard');
      const review = bar(page, 'Review');
      await button(group(standard, 'File'), 'New').focus();
      await page.keyboard.press('Alt+ArrowRight');
      await expect(group(standard, 'File').locator('[data-sortable-item]')).toHaveText([/Open/, /New/, /Save/]);
      await expect(button(group(standard, 'File'), 'New')).toBeFocused();
      await page.keyboard.press('Alt+PageDown');
      await expect(button(group(standard, 'Edit'), 'New')).toBeFocused();
      await page.keyboard.press('Enter');
      await menu(page).getByRole('menuitem', { name: 'Remove', exact: true }).click();
      await expect(button(group(standard, 'Edit'), 'Undo')).toBeFocused();

      // Across bars: "Move to…" takes the focus along.
      await button(standard, 'Undo').click();
      await menu(page).getByRole('menuitem', { name: /^Move to Review/ }).click();
      await expect(button(group(review, 'Review'), 'Undo')).toBeFocused();
    });

    test('the keys skip a bar that is not displayed; "Move to…" lists it, and focus stays', async ({ page }) => {
      const standard = bar(page, 'Standard');
      // What a background tab of the dock does with its content.
      const hide = (hidden: boolean) => page.getByTestId('review-bar').evaluate((element, off) => element.style.setProperty('display', off ? 'none' : ''), hidden);
      await hide(true);
      await button(group(standard, 'Format'), 'Italic').focus();
      await page.keyboard.press('Alt+PageDown');
      await expect(announced(page, 'Italic, position 2 of 3')).toHaveCount(1);
      await expect(button(group(standard, 'Format'), 'Italic')).toBeFocused();

      await page.keyboard.press('Enter');
      await menu(page).getByRole('menuitem', { name: /^Move to Review/ }).click();
      await expect(button(group(standard, 'Format'), 'Italic')).toHaveCount(0);
      await expect(button(group(standard, 'Format'), 'Underline')).toBeFocused();
      await hide(false);
      await expect(button(bar(page, 'Review'), 'Italic')).toBeVisible();
    });

    test('Reset puts the preset back, and Done leaves customize mode in both bars', async ({ page }) => {
      const standard = bar(page, 'Standard');
      await button(group(standard, 'File'), 'New').click();
      await menu(page).getByRole('menuitem', { name: 'Remove', exact: true }).click();
      await expect(button(group(standard, 'File'), 'New')).toHaveCount(0);

      // Something changed, so Reset asks in place first, with the focus on Cancel.
      await button(standard, 'Reset').click();
      const question = group(standard, 'Reset this toolbar?');
      await expect(button(question, 'Cancel')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(question).toHaveCount(0);
      await expect(button(standard, 'Reset')).toBeFocused();
      await expect(button(group(standard, 'File'), 'New')).toHaveCount(0);

      await button(standard, 'Reset').click();
      await button(question, 'Reset').click();
      await expect(button(group(standard, 'File'), 'New')).toBeVisible();

      // Back at the preset there is nothing to lose, so it does not ask.
      await button(standard, 'Reset').click();
      await expect(question).toHaveCount(0);

      await button(standard, 'Done').click();
      await expect(standard).toHaveAttribute('data-mode', 'use');
      await expect(button(standard, 'New')).toBeFocused();
      await expect(bar(page, 'Review')).toHaveAttribute('data-mode', 'use');
      await expect(page.getByTestId('customize')).toHaveAttribute('aria-pressed', 'false');
    });
  });
});

test.describe('button bar without JavaScript (#483 Q16, Q20)', () => {
  test.use({ javaScriptEnabled: false });

  test('the server renders every button disabled, on one clipped row', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto('/advanced/button-bar');
    const formatting = page.getByTestId('resizable-bar');
    await expect(formatting).not.toHaveAttribute('role', 'toolbar');
    await expect(formatting.locator('button')).toHaveCount(11);
    await expect(formatting.locator('button:not([disabled])')).toHaveCount(0);
    // One row: the bar is as high as its buttons, so nothing jumps when "More" takes over.
    const heights = await formatting.evaluate((el) => [el.getBoundingClientRect().height, el.querySelector('button')!.getBoundingClientRect().height]);
    expect(heights[0]).toBeLessThan(heights[1] * 1.5);
  });
});
