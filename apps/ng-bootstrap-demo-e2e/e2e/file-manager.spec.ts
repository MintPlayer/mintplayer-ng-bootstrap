import { test, expect, type Locator, type Page } from '@playwright/test';

// Smoke-test the file-manager demo. The component renders in the light DOM
// (#437), so the breadcrumb, tree and datatable are located by accessible name.
// The page has a second instance since #479 (the Drawing library): scope to the first.
const firstInstance = (page: Page) => page.getByRole('region', { name: 'File manager', exact: true });

test('file manager renders tree, datatable and breadcrumb on the enterprise route', async ({ page }) => {
  await page.goto('/enterprise/file-manager');
  await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {
    /* HMR keeps the socket open, so the network never idles: settle briefly, never hang */
  });
  const fm = firstInstance(page);

  // Page heading
  await expect(page.getByRole('heading', { name: 'File manager' })).toBeVisible();

  // Toolbar buttons are present
  await expect(fm.getByRole('button', { name: 'New folder' }).first()).toBeVisible();
  await expect(fm.getByRole('button', { name: 'Rename' }).first()).toBeVisible();

  // Breadcrumb starts at Home (current page). Since #481 D2 the current item carries aria-current, not its button.
  const home = fm.getByRole('button', { name: 'Home', exact: true });
  await expect(home).toBeVisible();
  await expect(fm.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem').last()).toHaveAttribute('aria-current', 'page');

  // Tree contains top-level folders from the mock data
  await expect(fm.getByRole('treeitem', { name: 'Documents' })).toBeVisible();
  await expect(fm.getByRole('treeitem', { name: 'Pictures' })).toBeVisible();

  // File-list shows the same folders at root level
  await expect(fm.getByRole('row', { name: /Documents/ })).toBeVisible();
});

test('navigating into a folder updates the breadcrumb', async ({ page }) => {
  await page.goto('/enterprise/file-manager');
  await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {
    /* HMR keeps the socket open, so the network never idles: settle briefly, never hang */
  });

  // Double-click the Documents folder row to navigate in
  await page.getByRole('row', { name: /Documents/ }).first().dblclick();

  // Breadcrumb now shows "Documents" as the current item (#481 D2: aria-current is on the item)
  const crumbs = firstInstance(page).getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem');
  await expect(crumbs.last()).toHaveText('Documents');
  await expect(crumbs.last()).toHaveAttribute('aria-current', 'page');

  // The new file list should show the child folders
  await expect(page.getByRole('row', { name: /Reports/ })).toBeVisible();
});

test('view mode toggle switches to icons grid', async ({ page }) => {
  await page.goto('/enterprise/file-manager');
  await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {
    /* HMR keeps the socket open, so the network never idles: settle briefly, never hang */
  });

  const fm = firstInstance(page);

  // Switch to icons via the toolbar toggle.
  await fm.getByRole('button', { name: 'Icons view' }).click();

  // The icon-grid container should now render gridcells in place of rows.
  await expect(fm.locator('.icon-card').first()).toBeVisible();
});

/**
 * #479 regressions (docs/prd/file-manager-libraries-479.md §2.1), on the existing interactive file
 * manager of this page. Written before the fix (plan M1): red until M2.
 */
test.describe('file manager regressions (#479)', () => {
  async function open(page: Page): Promise<Locator> {
    await page.goto('/enterprise/file-manager');
    const fm = page.getByRole('region', { name: 'File manager', exact: true });
    await expect(fm).toHaveAttribute('data-mp-hydrated');
    return fm;
  }

  const tool = (fm: Locator, name: string) => fm.getByRole('toolbar', { name: 'File manager toolbar' }).getByRole('button', { name, exact: true });
  const row = (fm: Locator, name: string) => fm.getByRole('row', { name: new RegExp(`\\b${name}\\b`) });
  const current = (fm: Locator) => fm.getByRole('navigation', { name: 'Breadcrumb' }).locator('[aria-current="page"]');

  test('item 1: Paste is disabled inside the folder on the clipboard and below it', async ({ page }) => {
    const fm = await open(page);
    await row(fm, 'Documents').click();
    await tool(fm, 'Cut').click();
    await row(fm, 'Documents').dblclick();
    await expect(current(fm)).toHaveText('Documents');
    await expect(tool(fm, 'Paste')).toBeDisabled();
    await row(fm, 'Reports').dblclick();
    await expect(current(fm)).toHaveText('Reports');
    await expect(tool(fm, 'Paste')).toBeDisabled();
  });

  test("item 2: a read-only folder's own flags refuse New folder and Paste in it", async ({ page }) => {
    const fm = await open(page);
    await page.getByRole('checkbox', { name: '"Documents" read-only' }).check();
    await row(fm, 'Pictures').click();
    await tool(fm, 'Copy').click();
    await row(fm, 'Documents').dblclick();
    await expect(current(fm)).toHaveText('Documents');
    await expect(tool(fm, 'New folder')).toBeDisabled();
    await expect(tool(fm, 'Paste')).toBeDisabled();
    await fm.getByRole('button', { name: 'Home', exact: true }).click();
    await expect(tool(fm, 'New folder')).toBeEnabled();
    await expect(tool(fm, 'Paste')).toBeEnabled();
  });

  test('item 3: folders stay first when the list is sorted by Modified', async ({ page }) => {
    const fm = await open(page);
    await row(fm, 'Documents').dblclick();
    await expect(current(fm)).toHaveText('Documents');
    // By its sort button: the header's own name includes the CSS sort arrows ("↑ Modified ↓").
    const modified = fm.getByRole('columnheader').filter({ has: page.getByRole('button', { name: 'Modified', exact: true }) });
    await modified.getByRole('button').click();
    await expect(modified).toHaveAttribute('aria-sort', 'ascending');
    await modified.getByRole('button').click();
    await expect(modified).toHaveAttribute('aria-sort', 'descending');
    // Newest first, folders first: Reports (1 May) and Invoices (28 Apr) before the files of 4 May.
    await expect(fm.locator('tr[data-row-key]')).toHaveCount(4);
    const keys = await fm.locator('tr[data-row-key]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-row-key')));
    expect(keys.slice(0, 2)).toEqual(['docs-reports', 'docs-invoices']);
  });
});
