import type { Locator, Page, test as testBase, expect as expectBase } from '@playwright/test';

type Test = typeof testBase;
type Expect = typeof expectBase;

/**
 * #479: one suite for the "Drawing library" section of the three file-manager demo pages
 * (docs/prd/file-manager-libraries-479.md §7). The pages are three fronts of one headless core and
 * render the same fixture with the same inputs, so they must behave identically.
 *
 * Found by role, name, the core's `data-*` contract (`data-row-key` is the node id) and the demo's
 * `data-testid` readouts, never by framework-specific markup. Written before the code (plan M1);
 * the section arrives in M9.
 */
export interface FileManagerLibrarySuiteOptions {
  path: string;
}

/** An OS file drag, as the browser would deliver it. */
async function dropFiles(page: Page, target: Locator, names: string[]): Promise<void> {
  const dataTransfer = await page.evaluateHandle((files) => {
    const transfer = new DataTransfer();
    files.forEach((name) => transfer.items.add(new File(['x'], name)));
    return transfer;
  }, names);
  await target.dispatchEvent('dragenter', { dataTransfer });
  await target.dispatchEvent('dragover', { dataTransfer });
  await target.dispatchEvent('drop', { dataTransfer });
}

const centre = (box: { x: number; y: number; width: number; height: number }) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

export function fileManagerLibrarySuite(test: Test, expect: Expect, options: FileManagerLibrarySuiteOptions): void {
  async function open(page: Page): Promise<Locator> {
    await page.goto(options.path);
    const fm = page.getByRole('region', { name: 'Drawing library' });
    await fm.scrollIntoViewIfNeeded();
    await expect(fm).toHaveAttribute('data-mp-hydrated');
    return fm;
  }

  const row = (fm: Locator, id: string) => fm.locator(`tr[data-row-key="${id}"]`);
  /** A column header, by its sort button: the header's own name includes the CSS sort arrows. Every demo column sorts. */
  const header = (fm: Locator, name: string) => fm.getByRole('columnheader').filter({ has: fm.page().getByRole('button', { name, exact: true }) });
  const rowKeys = (fm: Locator) => fm.locator('tr[data-row-key]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-row-key')));
  const tool = (fm: Locator, name: string) => fm.getByRole('toolbar').getByRole('button', { name, exact: true });
  const current = (fm: Locator) => fm.getByRole('navigation', { name: 'Breadcrumb' }).locator('[aria-current="page"]');
  /** A cell of the row that is neither its name link nor a selection checkbox. The list is a grid: its cells are gridcells. */
  const plainCell = (fm: Locator, id: string) => row(fm, id).getByRole('gridcell').last();
  const select = (fm: Locator, id: string) => plainCell(fm, id).click();
  const enter = async (fm: Locator, id: string, name: string) => {
    await plainCell(fm, id).dblclick();
    await expect(current(fm)).toHaveText(name);
  };

  test.describe('file manager: Drawing library (#479)', () => {
    test("shows the consumer's columns and kind badge, with numbers and dates in its locale (D4, D6, D18)", async ({ page }) => {
      const fm = await open(page);
      for (const name of ['Name', 'Kind', 'CRS', 'Entities', 'Size', 'Modified']) {
        await expect(header(fm, name)).toBeVisible();
      }
      const antwerpen = row(fm, 'antwerpen');
      await expect(antwerpen.locator('.badge')).toHaveText('Drawing');
      const [modified, entities] = await page.evaluate(() => [
        new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' }).format(new Date('2026-12-01T09:30:00Z')),
        new Intl.NumberFormat('nl-BE').format(1200),
      ]);
      await expect(antwerpen).toContainText(modified);
      await expect(antwerpen).toContainText(entities);
      await expect(row(fm, 'projects')).toContainText('1 item');
      await expect(row(fm, 'imports')).toContainText('0 items');
    });

    test('starts newest first with the folders first, and reports a header sort back (D3, D7)', async ({ page }) => {
      const fm = await open(page);
      const sort = page.getByTestId('library-sort');
      await expect(sort).toHaveText('Sort: modifiedAt descending');
      await expect.poll(() => rowKeys(fm)).toEqual(['projects', 'imports', 'shared', 'antwerpen', 'brugge']);
      await header(fm, 'Modified').getByRole('button').click();
      await expect(sort).toHaveText('Sort: modifiedAt ascending');
      await expect.poll(() => rowKeys(fm)).toEqual(['shared', 'imports', 'projects', 'brugge', 'antwerpen']);
    });

    test('a read-only folder refuses New folder, Upload and Paste (D2)', async ({ page }) => {
      const fm = await open(page);
      await select(fm, 'antwerpen');
      await tool(fm, 'Copy').click();
      await enter(fm, 'shared', 'Shared');
      await expect(tool(fm, 'New folder')).toBeDisabled();
      await expect(tool(fm, 'Upload')).toBeDisabled();
      await expect(tool(fm, 'Paste')).toBeDisabled();
      await fm.getByRole('button', { name: 'Home', exact: true }).click();
      await expect(tool(fm, 'Paste')).toBeEnabled();
    });

    test('Paste is disabled in the cut folder and below it (D1)', async ({ page }) => {
      const fm = await open(page);
      await select(fm, 'projects');
      await tool(fm, 'Cut').click();
      await enter(fm, 'projects', 'Projects');
      await expect(tool(fm, 'Paste')).toBeDisabled();
      await enter(fm, 'gent', 'Gent');
      await expect(tool(fm, 'Paste')).toBeDisabled();
      await fm.getByRole('button', { name: 'Home', exact: true }).click();
      await enter(fm, 'imports', 'Imports');
      await expect(tool(fm, 'Paste')).toBeEnabled();
    });

    test("draws command icons through iconResolver, and runs the consumer's commands (D13, D14)", async ({ page }) => {
      const fm = await open(page);
      await expect(tool(fm, 'New folder').locator('svg[data-icon="command:newFolder"]')).toBeAttached();
      const exportDxf = tool(fm, 'Export DXF');
      await expect(exportDxf.locator('svg[data-icon="export"]')).toBeAttached();
      await expect(exportDxf).toBeDisabled();
      await select(fm, 'antwerpen');
      await exportDxf.click();
      await expect(page.getByTestId('library-command')).toHaveText('Last command: export-dxf on Antwerpen');
      await plainCell(fm, 'antwerpen').click({ button: 'right' });
      const menu = fm.getByRole('menu');
      await menu.getByRole('menuitem', { name: 'Open in a new tab' }).click();
      await expect(page.getByTestId('library-command')).toHaveText('Last command: open-in-new-tab on Antwerpen');
    });

    test('links files, without following the link on a click (D15)', async ({ page }) => {
      const fm = await open(page);
      const link = row(fm, 'antwerpen').getByRole('link', { name: 'Antwerpen' });
      await expect(link).toHaveAttribute('href', /[?&]drawing=antwerpen\b/);
      await expect(row(fm, 'projects').getByRole('link')).toHaveCount(0);
      const before = page.url();
      await link.click();
      await expect(page).toHaveURL(before);
      await fm.getByRole('button', { name: 'Icons view' }).click();
      await expect(fm.getByRole('option', { name: 'Antwerpen' })).toHaveAttribute('href', /[?&]drawing=antwerpen\b/);
    });

    test('names the folder and counts its drawings in the delete confirmation (D16)', async ({ page }) => {
      const fm = await open(page);
      await enter(fm, 'projects', 'Projects');
      await select(fm, 'gent');
      const message = new Promise<string>((resolve) =>
        page.once('dialog', async (dialog) => {
          resolve(dialog.message());
          await dialog.dismiss();
        }),
      );
      await tool(fm, 'Delete').click();
      expect(await message).toBe('Delete the folder Gent and the 2 drawings in it?');
      await expect(row(fm, 'gent')).toBeVisible();
    });

    test('searches every folder and shows where each hit lives (D17)', async ({ page }) => {
      const fm = await open(page);
      await fm.getByRole('searchbox').fill('noord');
      await expect.poll(() => rowKeys(fm)).toEqual(['gent-noord']);
      await expect(row(fm, 'gent-noord')).toContainText('Projects › Gent');
      await expect(header(fm, 'Location')).toBeVisible();
    });

    test('keeps the query when a folder hit is opened, and searches below it (D17, M0 Q7)', async ({ page }) => {
      const fm = await open(page);
      await fm.getByRole('searchbox').fill('gent');
      await expect.poll(() => rowKeys(fm)).toEqual(expect.arrayContaining(['gent', 'gent-centrum', 'gent-noord']));
      await enter(fm, 'gent', 'Gent');
      await expect(fm.getByRole('searchbox')).toHaveValue('gent');
      await expect.poll(() => rowKeys(fm)).toEqual(expect.arrayContaining(['gent-centrum', 'gent-noord']));
      await expect.poll(() => rowKeys(fm)).not.toContain('gent');
    });

    test('lists an upload with its progress, cancels it, and refuses a file it does not accept (D9, D10)', async ({ page }) => {
      const fm = await open(page);
      await dropFiles(page, fm.locator('[data-fm-content]'), ['Kortrijk.dwg']);
      const uploads = fm.getByRole('region', { name: 'Uploads' });
      await expect(uploads).toContainText('Kortrijk');
      await expect(uploads.getByRole('progressbar')).toBeVisible();
      await uploads.getByRole('button', { name: 'Cancel upload of Kortrijk', exact: true }).click();
      await expect(uploads).toContainText('Cancelled');
      await dropFiles(page, fm.locator('[data-fm-content]'), ['notes.txt']);
      await expect(page.getByTestId('library-error')).toContainText('notes.txt');
      await expect(uploads).not.toContainText('notes');
    });

    test('uploads a file dropped on a folder row into that folder (D11)', async ({ page }) => {
      const fm = await open(page);
      await dropFiles(page, row(fm, 'imports'), ['Mechelen.dwg']);
      await expect(fm.getByRole('region', { name: 'Uploads' })).toContainText('Mechelen');
      await enter(fm, 'imports', 'Imports');
      await expect(fm.getByRole('link', { name: 'Mechelen', exact: true })).toBeVisible({ timeout: 10_000 });
    });

    test('moves a row dragged onto a folder in the tree (D12)', async ({ page }) => {
      const fm = await open(page);
      const from = centre((await row(fm, 'brugge').getByRole('link', { name: 'Brugge' }).boundingBox())!);
      const to = centre((await fm.getByRole('treeitem', { name: 'Imports' }).boundingBox())!);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 12, from.y + 12, { steps: 3 });
      await page.mouse.move(to.x, to.y, { steps: 12 });
      await page.mouse.up();
      await expect(row(fm, 'brugge')).toHaveCount(0);
      await enter(fm, 'imports', 'Imports');
      await expect(row(fm, 'brugge')).toBeVisible();
    });

    test.describe('on a narrow screen (D8)', () => {
      test.use({ viewport: { width: 390, height: 844 } });

      test('hides the tree behind a Folders button that opens it as a drawer', async ({ page }) => {
        const fm = await open(page);
        const folders = fm.getByRole('button', { name: 'Folders', exact: true });
        const tree = fm.getByRole('tree');
        await expect(tree).toBeHidden();
        await expect(folders).toBeVisible();
        await expect(folders).toHaveAttribute('aria-expanded', 'false');
        await folders.click();
        await expect(folders).toHaveAttribute('aria-expanded', 'true');
        await expect(tree).toBeVisible();
        await fm.getByRole('treeitem', { name: 'Shared' }).click();
        await expect(current(fm)).toHaveText('Shared');
        await expect(tree).toBeHidden();
        await expect(folders).toBeFocused();
        await folders.click();
        await expect(tree).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(tree).toBeHidden();
        await expect(folders).toHaveAttribute('aria-expanded', 'false');
        await expect(folders).toBeFocused();
      });
    });

    test('shows the tree and no Folders button on a wide screen (D8)', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const fm = await open(page);
      await expect(fm.getByRole('tree')).toBeVisible();
      await expect(fm.getByRole('button', { name: 'Folders', exact: true })).toBeHidden();
    });
  });

  /** Whether focus is inside `target` (a datatable row may focus itself or one of its cells). */
  const holdsFocus = (target: Locator) => target.evaluate((el) => el.contains(document.activeElement));
  const card = (fm: Locator, id: string) => fm.locator(`.icon-card[data-node-id="${id}"]`);
  const home = (fm: Locator) => fm.getByRole('button', { name: 'Home', exact: true }).click();

  /** The WCAG contrast of an element's text on the nearest opaque background behind it (#481 T3). */
  const contrastOf = (target: Locator) =>
    target.evaluate((el) => {
      const channels = (colour: string) => (colour.match(/[\d.]+/g) ?? []).map(Number);
      const backdrop = (node: Element | null): number[] => {
        for (let n = node; n; n = n.parentElement) {
          const [r, g, b, a = 1] = channels(getComputedStyle(n).backgroundColor);
          if (a >= 1) return [r, g, b];
        }
        return [255, 255, 255];
      };
      const linear = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      const luminance = ([r, g, b]: number[]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      const text = luminance(channels(getComputedStyle(el).color));
      const back = luminance(backdrop(el));
      return (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
    });

  /**
   * #481 (docs/prd/file-manager-gaps-481.md §9): written before the code (plan M1). Each test repeats the
   * gesture of the report (T1): the icon itself is double-clicked, Enter is pressed on a row, and a test
   * that needs focus to stay after a click uses the keyboard instead (WebKit does not focus a clicked
   * button, T2).
   */
  test.describe('file manager: the gaps of #481', () => {
    test("the issue's scenario: cut a drawing, press Enter on an empty folder, then Ctrl+V pastes there (D1)", async ({ page }) => {
      const fm = await open(page);
      await select(fm, 'antwerpen');
      await tool(fm, 'Cut').click();
      await select(fm, 'imports');
      await page.keyboard.press('Enter');
      await expect(current(fm)).toHaveText('Imports');
      await expect.poll(() => page.evaluate(() => document.activeElement?.tagName), { message: 'focus fell to <body> after opening the folder' }).not.toBe('BODY');
      await page.keyboard.press('ControlOrMeta+v');
      await expect(row(fm, 'antwerpen')).toBeVisible();
    });

    test('Enter on a folder row focuses its first row, and an empty folder focuses the list pane (D1)', async ({ page }) => {
      const fm = await open(page);
      await select(fm, 'projects');
      await page.keyboard.press('Enter');
      await expect(current(fm)).toHaveText('Projects');
      await expect.poll(() => holdsFocus(row(fm, 'gent')), { message: "focus is on Projects' first row" }).toBe(true);
      await home(fm);
      await select(fm, 'imports');
      await page.keyboard.press('Enter');
      await expect(current(fm)).toHaveText('Imports');
      await expect.poll(() => holdsFocus(fm.locator('[data-fm-content]')), { message: 'focus is in the empty folder' }).toBe(true);
    });

    test('a double click on a folder icon opens it and focuses its first entry, in the list and the icons view (D1, D10)', async ({ page }) => {
      const fm = await open(page);
      await row(fm, 'projects').locator('.row-icon').dblclick();
      await expect(current(fm)).toHaveText('Projects');
      await expect.poll(() => holdsFocus(row(fm, 'gent')), { message: "focus is on Projects' first row" }).toBe(true);
      await home(fm);
      await tool(fm, 'Icons view').click();
      await card(fm, 'projects').locator('.file-icon').dblclick();
      await expect(current(fm)).toHaveText('Projects');
      await expect(card(fm, 'gent')).toBeFocused();
    });

    test('Alt+↑ goes up a folder and focuses the folder it came out of (D1)', async ({ page }) => {
      const fm = await open(page);
      await enter(fm, 'projects', 'Projects');
      await select(fm, 'gent');
      await page.keyboard.press('Alt+ArrowUp');
      await expect(current(fm)).toHaveText('Home');
      await expect.poll(() => holdsFocus(row(fm, 'projects')), { message: 'focus is on the folder it came out of' }).toBe(true);
    });

    test('draws one separator between crumbs, and a screen reader reads none (D2)', async ({ page }) => {
      const fm = await open(page);
      await enter(fm, 'projects', 'Projects');
      await enter(fm, 'gent', 'Gent');
      const nav = fm.getByRole('navigation', { name: 'Breadcrumb' });
      const crumbs = nav.locator('.breadcrumb-item');
      await expect(crumbs).toHaveCount(3);
      const dividers = await crumbs.evaluateAll((items) => items.map((item) => getComputedStyle(item, '::before').content));
      // Bootstrap's own divider, set to the glyph, with empty alternative text: no "/" beside it.
      expect(dividers.slice(1)).toEqual([expect.stringMatching(/^"›"/), expect.stringMatching(/^"›"/)]);
      await expect(nav.locator('.breadcrumb-separator')).toHaveCount(0);
      expect(await nav.ariaSnapshot()).not.toMatch(/[›/]/);
    });

    for (const theme of ['light', 'dark'] as const) {
      test(`a refused rename says why beside the editor, readable on a selected row (${theme}; D5, T3)`, async ({ page }) => {
        const fm = await open(page);
        // The body host copies the theme when it is created; set both, before the message exists.
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-bs-theme', t);
          document.querySelectorAll('[data-mp-overlay]').forEach((h) => h.setAttribute('data-bs-theme', t));
        }, theme);
        await select(fm, 'imports');
        const height = (await row(fm, 'imports').boundingBox())!.height;
        await tool(fm, 'Rename').click();
        const editor = row(fm, 'imports').getByRole('textbox');
        await expect(editor).toBeFocused();
        await editor.fill('Projects');
        await editor.press('Enter');
        await expect(editor).toHaveAccessibleDescription('An item named Projects already exists here.');
        const id = (await editor.getAttribute('aria-describedby'))!;
        const message = page.locator(`[id="${id}"]`);
        await expect(message).toBeVisible();
        // Not clipped: what is drawn at its centre is the message itself.
        const box = (await message.boundingBox())!;
        const atCentre = await page.evaluate(
          ([x, y, i]) => !!document.getElementById(i as string)?.contains(document.elementFromPoint(x as number, y as number)),
          [box.x + box.width / 2, box.y + box.height / 2, id] as const,
        );
        expect(atCentre).toBe(true);
        expect(Math.round((await row(fm, 'imports').boundingBox())!.height), 'the row keeps its height').toBe(Math.round(height));
        expect(await contrastOf(message.getByText('An item named Projects already exists here.'))).toBeGreaterThanOrEqual(4.5);
      });
    }

    test('renames in the icons view through the prompt, from the toolbar (D6)', async ({ page }) => {
      const fm = await open(page);
      await tool(fm, 'Icons view').click();
      await card(fm, 'antwerpen').click();
      // window.prompt blocks the click until the dialog closes, so the listener dismisses it (as D16 does);
      // awaiting the dialog after the click deadlocks.
      const prompt = new Promise<string[]>((resolve) =>
        page.once('dialog', async (dialog) => {
          resolve([dialog.type(), dialog.message(), dialog.defaultValue()]);
          await dialog.dismiss();
        }),
      );
      await tool(fm, 'Rename').click();
      expect(await prompt).toEqual(['prompt', 'New name for Antwerpen', 'Antwerpen']);
      await expect(card(fm, 'antwerpen')).toContainText('Antwerpen');
    });

    test("starts the tree at the consumer's width, and reports a divider move back (D7)", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const fm = await open(page);
      const treePane = fm.locator('.splitter-pane').filter({ has: page.locator('.tree-pane') });
      expect(Math.round((await treePane.boundingBox())!.width), "the tree pane's width").toBe(240);
      const readout = page.getByTestId('library-tree-size');
      await expect(readout).toHaveText('Tree: 240 px');
      await fm.getByRole('separator', { name: 'Resize between panel 1 and panel 2' }).focus();
      await page.keyboard.press('ArrowRight');
      await expect(readout).not.toHaveText('Tree: 240 px');
    });

    test("a consumer's command sees the open folder: Upload here is disabled in a read-only one (D8)", async ({ page }) => {
      const fm = await open(page);
      await expect(tool(fm, 'Upload here')).toBeEnabled();
      await enter(fm, 'shared', 'Shared');
      await expect(tool(fm, 'Upload here')).toBeDisabled();
    });
  });
}
