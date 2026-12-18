import type { Locator, Page, test as testBase, expect as expectBase } from '@playwright/test';

type Test = typeof testBase;
type Expect = typeof expectBase;

/**
 * One suite for the three dock demo pages' "A layout that replaces another" section (#511, #512). The button swaps a
 * layout with weights for one without, whose palettes stand where other panes stood; the toolbar holds a priority nav
 * whose More panel must open over the dock. The pages are fronts of one core, and each framework renders at another
 * moment, so each runs all of it.
 */
export interface DockTaskSuiteOptions {
  path: string;
}

const task = (page: Page): Locator => page.getByRole('region', { name: 'Task workspace' });
const more = (page: Page): Locator => task(page).locator('button.priority-nav-more-toggle');
const overflow = (page: Page): Locator => task(page).locator('.priority-nav-overflow');

/** The part of an element that a pointer can reach, 0 to 1: what is cut off or covered does not answer. */
export const reachable = (panel: Locator): Promise<number> =>
  panel.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const rows = Array.from({ length: 10 }, (_, i) => box.top + (box.height * (i + 0.5)) / 10);
    const points = rows.flatMap((y) => [0.1, 0.5, 0.9].map((x) => [box.left + box.width * x, y] as const));
    return points.filter(([x, y]) => el.contains(document.elementFromPoint(x, y))).length / points.length;
  });

interface Fit {
  /** Every size the palette was painted at, in order, without repeats. */
  painted: number[];
  /** Its size now, and the size its content asks for. */
  size: number;
  content: number;
}

/**
 * The sizes a palette settled at on its way. Content size and weight differ by the few pixels a pane slides under its
 * divider, so a step of less than 4px is the same size.
 */
const steps = (painted: number[]): number[] => painted.filter((size, i) => i === 0 || Math.abs(size - painted[i - 1]) >= 4);

/**
 * Swaps the layout and records what is painted: the width of the Draw palette, and the height of Modify, whose split
 * is nested in another. A message posted from a frame runs after that frame's paint.
 */
async function switchToDrawing(page: Page): Promise<{ draw: Fit; modify: Fit }> {
  return task(page).evaluate(async (dock) => {
    const paneOf = (label: string) => dock.querySelector(`[aria-label="${label}"]`)?.closest<HTMLElement>('.splitter-pane') ?? null;
    const sizes = { draw: [] as number[], modify: [] as number[] };
    const note = (list: number[], size: number | undefined) => {
      if (size !== undefined && list.at(-1) !== Math.round(size)) list.push(Math.round(size));
    };
    const painted = () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => resolve();
          channel.port2.postMessage(null);
        }),
      );
    [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Switch to drawing')!.click();
    for (let frame = 0; frame < 60; frame += 1) {
      await painted();
      note(sizes.draw, paneOf('Draw tools')?.getBoundingClientRect().width);
      note(sizes.modify, paneOf('Modify tools')?.getBoundingClientRect().height);
    }
    // What the stack is without the size its panel gives it. Put back in the same task, so nothing sees it.
    const contentOf = (label: string, axis: 'width' | 'height') => {
      const stack = paneOf(label)!.firstElementChild as HTMLElement;
      const before = stack.style[axis];
      stack.style[axis] = 'max-content';
      const size = stack.getBoundingClientRect()[axis];
      stack.style[axis] = before;
      return size;
    };
    return {
      draw: { painted: sizes.draw, size: paneOf('Draw tools')!.getBoundingClientRect().width, content: contentOf('Draw tools', 'width') },
      modify: { painted: sizes.modify, size: paneOf('Modify tools')!.getBoundingClientRect().height, content: contentOf('Modify tools', 'height') },
    };
  });
}

export function dockTaskSuite(test: Test, expect: Expect, { path }: DockTaskSuiteOptions) {
  test.describe('bs-dock-manager: a layout that replaces another (#511)', () => {
    test.describe.configure({ timeout: 60_000 });

    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path);
      await expect(task(page).locator('.priority-nav[data-mp-hydrated]')).toHaveCount(1, { timeout: 15_000 });
      await task(page).scrollIntoViewIfNeeded();
    });

    test('fits each palette to its own content, not to the pane that stood there', async ({ page }) => {
      const { draw, modify } = await switchToDrawing(page);
      expect(Math.abs(draw.size - draw.content), JSON.stringify(draw)).toBeLessThan(4);
      expect(Math.abs(modify.size - modify.content), JSON.stringify(modify)).toBeLessThan(4);
      // The owner accepts one frame at an in-between size, in the nested split only (PRD Q5). More is a regression.
      expect(steps(draw.painted).length, `Draw was painted at ${draw.painted.join(', ')}`).toBeLessThanOrEqual(1);
      expect(steps(modify.painted).length, `Modify was painted at ${modify.painted.join(', ')}`).toBeLessThanOrEqual(2);
    });

    test('fits them the same the second time', async ({ page }) => {
      const first = await switchToDrawing(page);
      await page.getByRole('button', { name: 'Switch to reading' }).click();
      await expect(task(page).getByRole('group', { name: 'Draw tools' })).toHaveCount(0);
      const second = await switchToDrawing(page);
      expect(Math.abs(second.draw.size - first.draw.size)).toBeLessThan(2);
      expect(Math.abs(second.modify.size - first.modify.size)).toBeLessThan(2);
    });
  });

  test.describe("bs-dock-manager: More in a toolbar's priority nav (#512)", () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path);
      await expect(task(page).locator('.priority-nav[data-mp-hydrated]')).toHaveCount(1, { timeout: 15_000 });
      await task(page).evaluate((dock) => dock.scrollIntoView({ block: 'center', behavior: 'instant' }));
    });

    test('all of the panel can be pressed, Tab goes into it, and an action closes it', async ({ page }) => {
      await more(page).click();
      await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
      await expect.poll(() => reachable(overflow(page))).toBe(1);
      await page.keyboard.press('Tab');
      const first = overflow(page).locator('button:visible').first();
      await expect(first).toBeFocused();
      const name = (await first.textContent())!.trim();
      await first.click();
      await expect(page.getByTestId('last-action')).toHaveText(`Last action: ${name}`);
      await expect(more(page)).toHaveAttribute('aria-expanded', 'false');
      await expect(more(page)).toBeFocused();
    });

    test('a toolbar that moves closes its panel, and the panel opens upwards from the bottom tray', async ({ page }) => {
      await more(page).click();
      await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
      // Move mode, by keyboard: B takes the toolbar to the bottom tray, Enter finishes.
      const thumb = task(page).getByRole('button', { name: /Actions/ }).first();
      await thumb.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('b');
      await page.keyboard.press('Enter');
      await expect(more(page)).toHaveAttribute('aria-expanded', 'false');
      // The dock's bottom edge at the bottom of the window: no room below the toolbar. Instant: Bootstrap's page scrolls smoothly.
      await task(page).evaluate((dock) => dock.scrollIntoView({ block: 'end', behavior: 'instant' }));
      await more(page).click();
      await expect.poll(() => reachable(overflow(page))).toBe(1);
      const [panel, button] = [(await overflow(page).boundingBox())!, (await more(page).boundingBox())!];
      expect(panel.y + panel.height).toBeLessThanOrEqual(button.y + 2);
    });
  });
}
