import { parseMermaid, toMermaid } from './index';

const read = (text: string) => parseMermaid(text).chart!;
const links = (text: string) => read(`flowchart TB\n${text}`).connections.map((c) => [c.from.block, c.to.block, c.label ?? '', c.stroke ?? 'solid', c.arrow ?? 'end']);

describe('parseMermaid', () => {
  it('reads shapes, old and new, with quotes, entities and line breaks', () => {
    const chart = read('graph LR\na([Start]); b{"Is it #quot;hot#quot;?"}\nc@{ shape: doc, label: "One, two" }\nd["a<br/>b"] --> e[/in/]\nf[\\hand/] --> g((x)) --> h[(db)] --> i{{prep}} --> j[[sub]] --> k>off]');
    expect(chart.blocks.map((b) => [b.id, b.kind, b.text])).toEqual([
      ['a', 'terminator', 'Start'], ['b', 'decision', 'Is it "hot"?'], ['c', 'document', 'One, two'], ['d', 'process', 'a\nb'], ['e', 'data', 'in'],
      ['f', 'manual-operation', 'hand'], ['g', 'connector', 'x'], ['h', 'database', 'db'], ['i', 'preparation', 'prep'], ['j', 'predefined-process', 'sub'], ['k', 'off-page', 'off'],
    ]);
  });

  it('reads every kind of link', () => {
    expect(links('a --> b')).toEqual([['a', 'b', '', 'solid', 'end']]);
    expect(links('a --- b')).toEqual([['a', 'b', '', 'solid', 'none']]);
    expect(links('a -.-> b')).toEqual([['a', 'b', '', 'dashed', 'end']]);
    expect(links('a ==> b')).toEqual([['a', 'b', '', 'thick', 'end']]);
    expect(links('a -->|yes| b')).toEqual([['a', 'b', 'yes', 'solid', 'end']]);
    expect(links('a -- no way --> b')).toEqual([['a', 'b', 'no way', 'solid', 'end']]);
    expect(links('a -. maybe .-> b')).toEqual([['a', 'b', 'maybe', 'dashed', 'end']]);
    expect(links('a <--> b')).toEqual([['a', 'b', '', 'solid', 'both']]);
    expect(links('a ----> b')).toEqual([['a', 'b', '', 'solid', 'end']]);
    expect(links('a & b --> c & d').map((l) => l.slice(0, 2))).toEqual([['a', 'c'], ['a', 'd'], ['b', 'c'], ['b', 'd']]);
    expect(links('my-block --> other.one').map((l) => l.slice(0, 2))).toEqual([['my-block', 'other.one']]);
  });

  it('gives the exits of a decision by their labels, and a third one its own', () => {
    const chart = read('flowchart TB\nq{?} -->|no| a\nq -->|yes| b\nq --> c');
    expect(chart.connections.map((c) => c.from.port)).toEqual(['no', 'yes', 'exit3']);
    expect(chart.blocks[0].ports).toHaveLength(4);
  });

  it('keeps groups, and reports what it leaves out', () => {
    const r = parseMermaid('%% note\nflowchart RL\nsubgraph one [First]\n  subgraph two\n    a\n  end\n  b\nend\nstyle a fill:#f00\nclick a "x"\nthis is not mermaid');
    expect(r.chart!.groups).toEqual([{ id: 'one', label: 'First' }, { id: 'two', label: 'two', parent: 'one' }]);
    expect(r.chart!.blocks.map((b) => b.group)).toEqual(expect.arrayContaining(['two', 'one']));
    expect(r.direction).toBe('right');
    expect(r.notes.map((n) => [n.line, n.code])).toEqual([[2, 'left-out'], [9, 'left-out'], [10, 'left-out'], [11, 'unknown']]);
  });

  it('refuses another kind of diagram', () => {
    const r = parseMermaid('sequenceDiagram\nA->>B: hi');
    expect([r.chart, r.notes[0].code]).toEqual([null, 'not-a-flowchart']);
    expect(parseMermaid('').chart).toBeNull();
  });
});

describe('toMermaid', () => {
  it('writes what it reads, in the same order', () => {
    const text = 'flowchart TB\n  a(["Start"])\n  subgraph one["Input"]\n    b{"Is it #lt;hot#gt;?"}\n  end\n  c@{ shape: doc, label: "Ask" }\n  a --> b\n  b -->|"yes"| c\n  c -.-> a\n';
    expect(toMermaid(read(text))).toBe(text);
  });

  it('gives ids that Mermaid takes, each its own', () => {
    const block = (id: string) => ({ id, kind: 'set-pin', x: 0, y: 0, width: 10, height: 10, text: id });
    const text = toMermaid({ version: 1, blocks: [block('end'), block('a b'), block('a_b')], connections: [] }, { kinds: [{ kind: 'set-pin', label: '', shape: 'data' }], direction: 'right' });
    expect(text).toBe('flowchart LR\n  end_[/"end"/]\n  a_b[/"a b"/]\n  a_b_[/"a_b"/]\n');
    expect(read(text).blocks.map((b) => b.text)).toEqual(['end', 'a b', 'a_b']);
  });
});
