import { describe, expect, it } from 'vitest';
import {
  connectSplitter,
  connectSplitterPanel,
  dividerValues,
  dragSizes,
  fitSizes,
  isDividerInert,
  keySizes,
  rescaleSizes,
  type SplitterPanelLimit,
} from './splitter';
import { splitterScopedStyles } from './styles/splitter.scoped.styles';

const flex = (min = 50, max = Infinity): SplitterPanelLimit => ({ locked: false, min, max });
const locked: SplitterPanelLimit = { locked: true, min: 0, max: Infinity };

/** #474 D13 and S1: per-panel sizes, minimums and maximums. */
describe('per-panel limits', () => {
  it('writes the size and the limits on the pane, and leaves the divider to the splitter', () => {
    const view = connectSplitterPanel({ id: 'p', orientation: 'horizontal', hydrated: true, size: 'auto', minSize: 40, maxSize: null });
    expect(view.pane).toMatchObject({ 'data-size': 'auto', 'data-min-size': '40', 'data-max-size': null });
    expect(view.paneStyle).toEqual({});
    expect(connectSplitterPanel({ id: 'p', orientation: 'horizontal', hydrated: true, size: 120, minSize: null, maxSize: null }).paneStyle).toEqual({
      '--mp-splitter-pane-size': '120px',
    });
  });

  it('marks a divider inert beside a locked panel', () => {
    expect(isDividerInert([locked, flex()], 0)).toBe(true);
    expect(isDividerInert([flex(), flex(), locked], 0)).toBe(false);
    expect(isDividerInert([flex(), flex(), locked], 1)).toBe(true);
  });

  it('fits only the flexible panels into the space the locked ones leave, in proportion', () => {
    expect(fitSizes([100, 300, 300], [locked, flex(), flex()], 900)).toEqual([100, 400, 400]);
    expect(fitSizes([100, 400, 400], [locked, flex(), flex()], 900)).toBeNull();
  });

  it('holds a flexible panel inside its own minimum and maximum', () => {
    expect(fitSizes([100, 100], [flex(50, 150), flex()], 1000)).toEqual([150, 850]);
    expect(fitSizes([500, 500], [flex(300), flex()], 400)).toEqual([300, 100]);
  });

  it('drops the minimums in proportion when the space cannot hold them', () => {
    expect(fitSizes([300, 300], [flex(200), flex(200)], 200)).toEqual([100, 100]);
  });

  it('drags and steps between per-panel limits, and not at all across an inert divider', () => {
    expect(dragSizes([300, 300], 0, 200, 50, [flex(50, 400), flex()])).toEqual([400, 200]);
    expect(dragSizes([300, 300], 0, -200, 50, [flex(250), flex()])).toEqual([250, 350]);
    expect(dragSizes([300, 300], 0, 100, 50, [locked, flex()])).toEqual([300, 300]);
    const options = { orientation: 'horizontal' as const, total: 600, min: 50, fine: false };
    expect(keySizes([300, 300], 0, 'End', { ...options, limits: [flex(50, 350), flex()] })).toEqual([350, 250]);
    expect(keySizes([300, 300], 0, 'Home', { ...options, limits: [flex(), flex(50, 400)] })).toEqual([200, 400]);
    expect(keySizes([300, 300], 0, 'ArrowRight', { ...options, limits: [flex(), locked] })).toBeNull();
  });
});

/** #481 D7: a panel's starting size, which a divider then moves like any other. */
describe('initialSize', () => {
  const none = { size: null, minSize: null, maxSize: null };

  it('renders a px or any CSS length as the starting basis, so the server HTML has it', () => {
    const px = connectSplitterPanel({ id: 'p', orientation: 'horizontal', hydrated: false, ...none, initialSize: 240 });
    expect(px.pane['data-initial-size']).toBe('240px');
    expect(px.paneStyle['--mp-splitter-pane-initial-size']).toBe('240px');
    const percent = connectSplitterPanel({ id: 'p', orientation: 'horizontal', hydrated: false, ...none, initialSize: '25%' });
    expect(percent.paneStyle['--mp-splitter-pane-initial-size']).toBe('25%');
  });

  it('locks nothing and is never read as a limit, so rescaling stays proportional', () => {
    const view = connectSplitterPanel({ id: 'p', orientation: 'horizontal', hydrated: true, ...none, initialSize: 240 });
    expect(view.pane).toMatchObject({ 'data-size': null, 'data-min-size': null, 'data-max-size': null });
  });

  it('never lets a stored size crowd the other panes: the sheet clamps the basis', () => {
    // A width kept from a wide screen must not take the whole of a narrow one: min(<initialSize>, 100% - <the others' minimum>).
    expect(splitterScopedStyles.replace(/\s+/g, ' ')).toMatch(/min\(var\(--mp-splitter-pane-initial-size\), 100% - [^;]+\)/);
  });

  it('renders nothing new without one, or with a value that is not a size', () => {
    for (const initialSize of [null, -10, Number.NaN, '']) {
      const view = connectSplitterPanel({ id: 'p', orientation: 'horizontal', hydrated: true, ...none, initialSize });
      expect(view.pane['data-initial-size'] ?? null, String(initialSize)).toBeNull();
      expect(view.paneStyle, String(initialSize)).toEqual({});
    }
  });
});

describe('connectSplitter', () => {
  it('classes the root by orientation, touch mode and an in-flight drag', () => {
    const view = connectSplitter({ orientation: 'vertical', touchMode: true, resizing: true, hydrated: true });
    expect(view.root['class']).toBe('splitter vertical touch-mode resizing');
    expect(view.root['data-mps']).toBeUndefined();
  });
});

describe('connectSplitterPanel', () => {
  const none = { size: null, minSize: null, maxSize: null };

  it('renders a static separator; the splitter makes it focusable once it knows both neighbours', () => {
    const server = connectSplitterPanel({ id: 'p1', orientation: 'horizontal', hydrated: false, ...none });
    expect(server.divider).toMatchObject({ role: 'separator', 'aria-orientation': 'vertical' });
    expect(server.divider).not.toHaveProperty('tabindex');
    expect(server.pane['id']).toBe('p1-pane');
    expect(connectSplitterPanel({ id: 'p1', orientation: 'vertical', hydrated: true, ...none }).divider).toMatchObject({
      'aria-orientation': 'horizontal',
    });
  });
});

describe('dragSizes', () => {
  it('moves space between the pair', () => {
    expect(dragSizes([300, 300, 200], 1, 50, 50)).toEqual([300, 350, 150]);
  });

  it('keeps both sides at the minimum', () => {
    expect(dragSizes([300, 300], 0, -400, 50)).toEqual([50, 550]);
    expect(dragSizes([300, 300], 0, 400, 50)).toEqual([550, 50]);
  });
});

describe('keySizes', () => {
  const options = { orientation: 'horizontal' as const, total: 1000, min: 50, fine: false };

  it('steps 10%, or 1% when fine', () => {
    expect(keySizes([500, 500], 0, 'ArrowRight', options)).toEqual([600, 400]);
    expect(keySizes([500, 500], 0, 'ArrowLeft', { ...options, fine: true })).toEqual([490, 510]);
  });

  it('ignores the off-axis arrows and unknown keys', () => {
    expect(keySizes([500, 500], 0, 'ArrowDown', options)).toBeNull();
    expect(keySizes([500, 500], 0, 'x', options)).toBeNull();
    expect(keySizes([500, 500], 0, 'ArrowDown', { ...options, orientation: 'vertical' })).toEqual([600, 400]);
  });

  it('Home and End go to the limits; a move past one clamps; nothing to do is null', () => {
    expect(keySizes([500, 500], 0, 'Home', options)).toEqual([50, 950]);
    expect(keySizes([500, 500], 0, 'End', options)).toEqual([950, 50]);
    expect(keySizes([100, 900], 0, 'ArrowLeft', options)).toEqual([50, 950]);
    expect(keySizes([50, 950], 0, 'Home', options)).toBeNull();
  });

  it('is null without a pair or a size', () => {
    expect(keySizes([500, 500], 1, 'ArrowRight', options)).toBeNull();
    expect(keySizes([500, 500], 0, 'ArrowRight', { ...options, total: 0 })).toBeNull();
  });
});

describe('rescaleSizes', () => {
  it('keeps the ratios', () => {
    expect(rescaleSizes([100, 300], 800)).toEqual([200, 600]);
  });

  it('does nothing below 1px, without a ratio, or for a non-finite space', () => {
    expect(rescaleSizes([100, 300], 400.5)).toBeNull();
    expect(rescaleSizes([0, 0], 400)).toBeNull();
    expect(rescaleSizes([], 400)).toBeNull();
    expect(rescaleSizes([100, 300], NaN)).toBeNull();
  });

  it('treats a negative space as 0', () => {
    expect(rescaleSizes([100, 300], -5)).toEqual([0, 0]);
  });
});

describe('dividerValues', () => {
  it('reports percent of the whole, with the pair as text', () => {
    expect(dividerValues([200, 600], 0, 800, 40)).toEqual({
      'aria-valuenow': 25,
      'aria-valuemin': 5,
      'aria-valuemax': 95,
      'aria-valuetext': '25% / 75%',
    });
    expect(dividerValues([200, 600], 1, 800, 40)).toBeNull();
  });
});
