import { FlowEditor } from '@mintplayer/ui-core/flowchart';
import { toSvg } from './index';

const editor = () =>
  new FlowEditor({
    chart: {
      version: 1,
      blocks: [
        { id: 'a', kind: 'decision', x: 0, y: 0, width: 180, height: 100, text: 'Is a < b & "c"?' },
        { id: 'b', kind: 'process', x: 0, y: 200, width: 160, height: 60, text: 'Done', tone: 'success' },
      ],
      connections: [{ id: 'c1', from: { block: 'a', port: 'yes' }, to: { block: 'b', port: 'in' }, label: 'yes', stroke: 'dashed' }],
    },
  });
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');

describe('toSvg', () => {
  it('is well-formed, with every block, line and label as real SVG', () => {
    const doc = parse(toSvg(editor()));
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.querySelectorAll('g')).toHaveLength(2);
    expect(doc.querySelectorAll('foreignObject')).toHaveLength(0);
    expect([...doc.querySelectorAll('text')].map((t) => t.textContent).join('|')).toContain('yes');
    expect(doc.documentElement.textContent).toMatch(/< b\s*&\s*"c"\?/);
    expect(doc.querySelector('path[stroke-dasharray]')).not.toBeNull();
  });

  it("takes an app's own content of a block as a foreignObject", () => {
    const doc = parse(toSvg(editor(), { content: (b) => (b.id === 'b' ? '<b>5 V</b>' : null), background: null }));
    expect(doc.querySelectorAll('foreignObject')).toHaveLength(1);
    expect(doc.querySelector('foreignObject')!.textContent).toBe('5 V');
  });

  it('leaves nothing behind in the page', () => {
    toSvg(editor());
    expect(document.body.childElementCount).toBe(0);
  });
});
