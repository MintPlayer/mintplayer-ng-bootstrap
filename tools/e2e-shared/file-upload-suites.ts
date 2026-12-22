import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, test as testBase, expect as expectBase } from '@playwright/test';

type Test = typeof testBase;
type Expect = typeof expectBase;

/**
 * One suite for the three file-upload demo pages (#517). Each page has an upload with `folders`, whose region is
 * named "Folder drop zone" and lists only text files; `[data-testid=folder-result]` tells what was found.
 */
export function fileUploadSuite(test: Test, expect: Expect, { path }: { path: string }) {
  /** 121 files: 120 photographs in a folder (more than one batch) and a note. */
  const project = (dir: string) => {
    const root = join(dir, 'project');
    mkdirSync(join(root, 'a Files', 'photos'), { recursive: true });
    writeFileSync(join(root, 'a Files', 'notes.txt'), 'notes');
    Array.from({ length: 120 }, (_, i) => writeFileSync(join(root, 'a Files', 'photos', `p${i}.jpg`), 'x'));
    return root;
  };
  const zone = (page: Page) => page.getByRole('region', { name: 'Folder drop zone' });
  const upload = (page: Page) => page.locator('.file-upload[data-mp-hydrated]').filter({ has: zone(page) });
  const expectProject = async (page: Page) => {
    await expect(page.getByTestId('folder-result')).toContainText('121 found, 1 listed. First: project/a Files/');
    await expect(upload(page).locator('li')).toHaveCount(1);
    await expect(upload(page).locator('li')).toContainText('notes.txt');
    await expect(zone(page)).not.toHaveAttribute('aria-busy');
  };

  test.describe('file upload, folders', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(path);
      await expect(upload(page)).toHaveCount(1);
    });

    test('takes a chosen folder, and lists only what passes the filter', async ({ page }, info) => {
      const chooser = page.waitForEvent('filechooser');
      await upload(page).getByText('Browse for a folder').click();
      await (await chooser).setFiles(project(info.outputDir));
      await expectProject(page);
    });

    test('takes a dropped folder, with the same paths', async ({ page, browserName }, info) => {
      test.skip(browserName !== 'chromium', 'only CDP can drop a real folder');
      const files = [project(info.outputDir)];
      await zone(page).scrollIntoViewIfNeeded();
      const box = (await zone(page).boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      const at = { x: box.x + 20, y: box.y + 20, data: { items: [], files, dragOperationsMask: 1 } };
      await cdp.send('Input.dispatchDragEvent', { type: 'dragEnter', ...at });
      await cdp.send('Input.dispatchDragEvent', { type: 'dragOver', ...at });
      await cdp.send('Input.dispatchDragEvent', { type: 'drop', ...at });
      await expectProject(page);
    });

    test('reaches both inputs by keyboard, each with the ring on its own button', async ({ page }) => {
      const files = upload(page).locator('.browse-files');
      const folder = upload(page).locator('.browse-folder');
      await upload(page).getByLabel('Choose files to upload').focus();
      await page.keyboard.press('Shift');
      await expect(files).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Tab');
      await expect(upload(page).getByLabel('Choose a folder to upload')).toBeFocused();
      await expect(folder).toHaveCSS('outline-style', 'solid');
      await expect(files).not.toHaveCSS('outline-style', 'solid');
    });
  });
}
