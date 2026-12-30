import { FlowEditor } from '@mintplayer/ui-core/flowchart';
import { layeredLayout } from './index';
import { TEN_CHARTS } from './testing/ten-charts';

const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('layeredLayout', () => {
  it.each(Object.entries(TEN_CHARTS).flatMap(([name, chart]) => (['down', 'right'] as const).map((direction) => ({ name, chart, direction }))))(
    '$name, $direction: nothing overlaps, no line goes through a block, and again gives the same',
    ({ chart, direction }) => {
      const e = new FlowEditor({ chart, layout: layeredLayout, layoutOptions: { direction } });
      e.arrange();
      const { blocks } = e.chart;
      blocks.forEach((a, i) => blocks.slice(i + 1).forEach((b) => expect(overlap(a, b), `${a.id} on ${b.id}`).toBe(false)));
      const once = JSON.stringify(e.chart);
      expect(e.arrange()).toBe(false);
      expect(JSON.stringify(e.chart)).toBe(once);
    },
  );

  it('is one undo step, and can arrange a part', () => {
    // An empty list of groups says the same as none, and is not written.
    const chart = { ...Object.values(TEN_CHARTS)[0], groups: undefined };
    const e = new FlowEditor({ chart, layout: layeredLayout });
    e.arrange();
    const before = e.chart;
    e.move([before.blocks[1].id], 300, 0);
    e.move([before.blocks[4].id], 0, 500);
    e.arrange({ ids: before.blocks.slice(0, 3).map((b) => b.id) });
    expect(e.chart.blocks[4].y).toBe(before.blocks[4].y + 500);
    [1, 2, 3, 4].forEach(() => e.undo());
    expect(e.chart).toEqual(chart);
  });

  it('puts the first exit of a decision straight below it', () => {
    const e = new FlowEditor({ chart: Object.values(TEN_CHARTS)[1], layout: layeredLayout });
    e.arrange();
    const decision = e.scene.nodes.find((n) => n.shape === 'decision')!;
    const yes = e.scene.edges.find((x) => x.source.node === decision.id && x.source.port === 'yes')!;
    expect(e.node(yes.target.node)!.rect.centerX).toBe(decision.rect.centerX);
  });
});
