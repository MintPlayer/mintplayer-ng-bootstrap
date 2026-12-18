import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPopoverOpen, roomBeside, showBeside } from './beside-popover';
import { stubPopovers } from './testing/popovers';

const viewport = { width: 1000, height: 600, margin: 8 };

describe('roomBeside', () => {
  it('is the height of the larger side, without the gap and the margin', () => {
    expect(roomBeside({ top: 100, bottom: 140 }, viewport, 2)).toBe(600 - 140 - 2 - 8);
    expect(roomBeside({ top: 500, bottom: 540 }, viewport, 2)).toBe(500 - 2 - 8);
  });

  it('never exceeds the viewport, also for an anchor scrolled out of it', () => {
    expect(roomBeside({ top: -300, bottom: -260 }, viewport, 2)).toBe(600 - 16);
    expect(roomBeside({ top: 0, bottom: 600 }, viewport, 2)).toBe(0);
  });
});

describe('a manual popover beside its anchor (#512)', () => {
  let open: () => Element[];
  let anchor: HTMLElement;
  let panel: HTMLElement;
  let natural = 200;
  let anchorTop = 100;

  beforeEach(() => {
    natural = 200;
    anchorTop = 100;
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    document.body.innerHTML = '<div id="anchor"></div><div id="panel" popover="manual"></div>';
    anchor = document.getElementById('anchor') as HTMLElement;
    panel = document.getElementById('panel') as HTMLElement;
    anchor.getBoundingClientRect = () => new DOMRect(300, anchorTop, 400, 40);
    // What a sheet does with the cap: the panel is as high as its content, up to the room.
    panel.getBoundingClientRect = () => new DOMRect(0, 0, 160, Math.min(natural, parseFloat(panel.style.getPropertyValue('--mp-anchored-room')) || natural));
    open = stubPopovers();
  });
  afterEach(() => vi.restoreAllMocks());

  const at = () => ['left', 'top', 'room', 'width'].map((name) => parseFloat(panel.style.getPropertyValue(`--mp-anchored-${name}`)));

  it('shows it in the top layer, under the end of its anchor', () => {
    const shown = showBeside(anchor, panel, { side: 'bottom', gap: 2, align: () => 'end' });
    expect(open()).toEqual([panel]);
    expect(at()).toEqual([700 - 160, 142, 450, 400]);
    shown?.hide();
    expect(open()).toEqual([]);
  });

  it('caps a long panel at the room, and opens it on the side that has it', () => {
    natural = 2000;
    const sides: string[] = [];
    showBeside(anchor, panel, { side: 'bottom', gap: 2, placed: (side) => sides.push(side) })?.hide();
    expect(at().slice(1, 3)).toEqual([142, 450]);
    anchorTop = 500;
    showBeside(anchor, panel, { side: 'bottom', gap: 2, placed: (side) => sides.push(side) })?.hide();
    expect(at().slice(1, 3)).toEqual([8, 490]);
    expect(sides).toEqual(['bottom', 'top']);
  });

  it('follows its anchor on a scroll, until it is hidden', async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const shown = showBeside(anchor, panel, { side: 'bottom', gap: 2 });
    anchorTop = 50;
    window.dispatchEvent(new Event('scroll'));
    await frame();
    expect(at()[1]).toBe(92);
    shown?.hide();
    anchorTop = 10;
    window.dispatchEvent(new Event('scroll'));
    await frame();
    expect(at()[1]).toBe(92);
  });

  it('says so, once, when the browser closed it: a move in the document fires no event', async () => {
    const lost = vi.fn();
    const shown = showBeside(anchor, panel, { side: 'bottom', gap: 2, lost });
    anchor.before(panel);
    shown?.place();
    shown?.place();
    expect(lost).toHaveBeenCalledTimes(1);
    expect(isPopoverOpen(panel)).toBe(false);
  });

  it('leaves the panel to its sheet where there are no popovers, or the front has not rendered it as one', () => {
    panel.removeAttribute('popover');
    expect(showBeside(anchor, panel, { side: 'bottom', gap: 2 })).toBeNull();
    panel.setAttribute('popover', 'manual');
    delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
    expect(showBeside(anchor, panel, { side: 'bottom', gap: 2 })).toBeNull();
    expect(isPopoverOpen(panel)).toBe(false);
  });
});
