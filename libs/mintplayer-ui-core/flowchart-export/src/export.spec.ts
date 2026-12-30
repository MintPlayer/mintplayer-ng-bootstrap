import { FlowEditor } from '@mintplayer/ui-core/flowchart';
import { downloadFlowChart, printFlowChart, toPng, toSvg } from './index';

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

describe('toPng', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('draws the picture at the scale asked for', async () => {
    const drawn = vi.fn();
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: drawn, scale: vi.fn(), measureText: (t: string) => ({ width: t.length * 7 }) }), toBlob: (done: (b: Blob) => void) => done(new Blob(['png'], { type: 'image/png' })) };
    vi.stubGlobal('Image', class { src = ''; width = 200; height = 100; decode() { return Promise.resolve(); } });
    const make = document.createElement.bind(document);
    const spy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => (tag === 'canvas' ? canvas : make(tag))) as never);
    const one = await toPng(editor(), { scale: 1 });
    const { width } = canvas;
    await toPng(editor(), { scale: 3 });
    spy.mockRestore();
    expect([one.type, drawn.mock.calls.length, width > 0, Math.round(canvas.width / width)]).toEqual(['image/png', 2, true, 3]);
  });
});

describe('printFlowChart and downloadFlowChart', () => {
  it('prints the whole chart in a frame of its own, which goes away after', async () => {
    vi.useFakeTimers();
    const print = vi.fn();
    const appended = document.body.append.bind(document.body);
    const append = vi.spyOn(document.body, 'append').mockImplementation((...nodes) => {
      appended(...nodes);
      nodes.filter((n): n is HTMLIFrameElement => n instanceof HTMLIFrameElement).forEach((f) => Object.assign(f.contentWindow!, { print, focus: () => undefined }));
    });
    await printFlowChart(editor(), { title: 'Fan' });
    const frame = document.querySelector('iframe')!;
    expect([print.mock.calls.length, frame.contentDocument!.title, frame.contentDocument!.querySelectorAll('svg g').length]).toEqual([1, 'Fan', 2]);
    // The page itself keeps its styles and gets none.
    expect(document.head.querySelector('style')).toBeNull();
    frame.contentWindow!.dispatchEvent(new Event('afterprint'));
    vi.advanceTimersByTime(1000);
    expect(document.querySelector('iframe')).toBeNull();
    append.mockRestore();
    vi.useRealTimers();
  });

  it('offers a file under its name', () => {
    const links: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { links.push(this.download); });
    const types: string[] = [];
    vi.stubGlobal('URL', Object.assign(Object.create(URL), { createObjectURL: (b: Blob) => { types.push(b.type); return 'blob:x'; }, revokeObjectURL: vi.fn() }));
    downloadFlowChart('<svg/>', 'chart.svg');
    downloadFlowChart(new Blob([], { type: 'image/png' }), 'chart.png');
    expect([links, types]).toEqual([['chart.svg', 'chart.png'], ['image/svg+xml', 'image/png']]);
    click.mockRestore();
    vi.unstubAllGlobals();
  });
});
