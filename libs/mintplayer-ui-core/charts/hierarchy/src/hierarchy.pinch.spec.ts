import { el, hostCore } from '../../../_conformance/host-core';
import { hierarchyChartCore, type HierarchyChartInputs } from './hierarchy.core';

const data = { id: 'r', name: 'r', children: [{ id: 'a', name: 'a', value: 6 }, { id: 'b', name: 'b', value: 4 }] };

const defaults: HierarchyChartInputs = {
  data: null, layout: 'sunburst', rootId: null, maxDepth: null, minAngle: 0, minSize: 0, showLabels: false, labelFontSize: 11, backdrop: '#ffffff',
  colorMin: 0, colorMax: 100, colorStart: '#ff0000', colorEnd: '#00ff00', transitionDuration: 0, locale: 'en', zoomGestures: 'wheel pinch', zoomHintLabel: null,
  showBreadcrumb: false, breadcrumbLabel: '', zoomOutLabel: '', metricUnitLabel: '', valueUnitLabel: '', loadingLabel: '', inputLabel: null,
  tooltipFormatter: null, labelFormatter: null, loadChildren: null,
};

/** The gesture itself is `ui-core/pan-zoom`'s (#187); this is what the chart does with its steps. */
describe('hierarchy chart: pinch and pan', () => {
  const open = (more = {}) => {
    const h = hostCore(hierarchyChartCore, { ...defaults, data, ...more }, { markup: () => el('div', { class: 'chart' }) });
    h.attach();
    const chart = h.host.querySelector<HTMLElement>('.chart')!;
    chart.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400 }) as DOMRect;
    const send = (type: string, pointerId: number, x: number, pointerType = 'touch') =>
      chart.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, pointerType, button: 0, clientX: x, clientY: 200 }));
    return { h, send, view: () => h.state().view };
  };

  it('spreads and squeezes round the middle of the fingers, and follows them', () => {
    const { send, view } = open();
    send('pointerdown', 1, 100);
    send('pointerdown', 2, 200);
    send('pointermove', 2, 300);
    expect(view().zoom).toBeCloseTo(2, 5);
    const before = view();
    // Both fingers 40 px to the right: a pan.
    send('pointermove', 1, 140);
    send('pointermove', 2, 340);
    expect(view().zoom).toBeCloseTo(2, 5);
    expect(view()).not.toEqual(before);
    send('pointerup', 2, 340);
    const after = view();
    send('pointermove', 1, 10);
    expect(view()).toEqual(after);
  });

  it('a mouse drags the magnified chart until it is released', () => {
    const { send, view } = open();
    send('pointerdown', 1, 100);
    send('pointerdown', 2, 200);
    send('pointermove', 2, 300);
    send('pointerup', 1, 100);
    send('pointerup', 2, 300);
    const before = view();
    send('pointerdown', 9, 200, 'mouse');
    send('pointermove', 9, 160, 'mouse');
    expect(view()).not.toEqual(before);
    send('pointerup', 9, 160, 'mouse');
    const after = view();
    send('pointermove', 9, 100, 'mouse');
    expect(view()).toEqual(after);
  });

  it('leaves a pinch alone when the app turned it off', () => {
    const { send, view } = open({ zoomGestures: 'wheel' });
    send('pointerdown', 1, 100);
    send('pointerdown', 2, 200);
    send('pointermove', 2, 300);
    expect(view().zoom).toBe(1);
  });
});
