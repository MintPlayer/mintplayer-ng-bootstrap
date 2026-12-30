import { layeredLayout } from '@mintplayer/ui-core/flowchart-layout';
import { TEN_CHARTS } from '../../flowchart-layout/src/testing/ten-charts';
import { flowCommands, groupCommands, type FlowCommand } from './commands';
import { FlowEditor } from './editor';
import { applyFlowEdit, invertFlowEdit, parseFlowChart } from './json';
import type { FlowChart, FlowEdit } from './types';

const block = (id: string, x: number, y: number, more = {}) => ({ id, kind: 'process', x, y, width: 160, height: 60, text: id.toUpperCase(), ...more });
const line = (id: string, from: string, to: string, port = 'out') => ({ id, from: { block: from, port }, to: { block: to, port: 'in' } });
const chart: FlowChart = {
  version: 1,
  blocks: [block('a', 0, 0), block('b', 0, 140), block('c', 0, 280), block('d', 300, 140, { kind: 'decision', width: 180, height: 100 })],
  connections: [line('c1', 'a', 'b'), line('c2', 'b', 'c')],
};
const make = (options = {}) => new FlowEditor({ chart, ...options });
/** A small generator with a fixed seed: the same edits at every run. */
const random = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

describe('FlowEditor: changes', () => {
  it('hands back the same plain object until something changes, and keeps the data of an app', () => {
    const data = { pin: 5 };
    const own = { ...chart, blocks: [block('a', 0, 0, { data })], connections: [] };
    const e = new FlowEditor({ chart: own });
    expect(e.chart).toBe(own);
    e.move(['a'], 10, 0);
    expect(e.chart).toBe(e.chart);
    expect(e.chart).not.toBe(own);
    expect(e.chart.blocks[0].data).toBe(data);
  });

  it('undoes any row of edits back to the same document, and redoes it', () => {
    const next = random(187);
    const e = make({ layout: layeredLayout });
    const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
    const steps: (() => unknown)[] = [
      () => e.add(pick(['process', 'decision', 'document']), { x: next() * 800, y: next() * 800 }),
      () => e.move([pick(e.chart.blocks)?.id ?? ''], Math.round(next() * 100), 20),
      () => e.setText(pick(e.chart.blocks)?.id ?? '', 'Text ' + next()),
      () => e.setTone([pick(e.chart.blocks)?.id ?? ''], 'danger'),
      () => e.addAfter({ block: pick(e.chart.blocks)?.id ?? '', port: 'out' }, 'process'),
      () => e.insertOn(pick(e.chart.connections)?.id ?? '', { kind: 'data' }),
      () => e.remove({ blocks: [pick(e.chart.blocks)?.id ?? ''], connections: [] }),
      () => e.group('Group', e.chart.blocks.slice(0, 2).map((b) => b.id)),
      () => e.fold(e.chart.groups?.[0]?.id ?? '', next() > 0.5),
      () => e.reorder(pick(e.chart.blocks)?.id ?? '', 1),
      () => e.paste(e.copy(e.chart.blocks.slice(0, 2).map((b) => b.id)) || '{}'),
      () => e.setConnection(pick(e.chart.connections)?.id ?? '', { waypoints: [{ x: 5, y: 5 }] }, 'waypoint'),
      () => e.arrange(),
    ];
    const seen = [JSON.stringify(e.chart)];
    e.onEdit(() => seen.push(JSON.stringify(e.chart)));
    Array.from({ length: 120 }).forEach(() => pick(steps)());
    expect(seen.length).toBeGreaterThan(60);
    const edits = seen.length;
    const last = seen.at(-1);
    while (e.snapshot.canUndo) e.undo();
    expect(JSON.stringify(e.chart)).toBe(seen[0]);
    while (e.snapshot.canRedo) e.redo();
    expect(JSON.stringify(e.chart)).toBe(last);
    expect(seen).toHaveLength(edits * 3 - 2);
  });

  it('reports each edit as data that can be applied elsewhere, and taken back', () => {
    const e = make();
    const edits: FlowEdit[] = [];
    e.onEdit((edit) => edits.push(edit));
    e.insertOn('c1', { kind: 'decision' });
    e.remove({ blocks: ['c'], connections: [] });
    const there = edits.map((edit) => JSON.parse(JSON.stringify(edit)) as FlowEdit).reduce<FlowChart>((c, edit) => applyFlowEdit(c, edit), chart);
    expect(there).toEqual(e.chart);
    expect([...edits].reverse().reduce<FlowChart>((c, edit) => applyFlowEdit(c, invertFlowEdit(edit)), there)).toEqual(chart);
  });

  it('asks canChange before every change, undo included, and shows and says the reason', () => {
    let no = false;
    const e = make({ canChange: () => (no ? 'Not while it runs.' : (true as const)) });
    e.move(['a'], 10, 0);
    no = true;
    expect(e.move(['a'], 10, 0)).toBe(false);
    expect([e.snapshot.notice, e.announcer.snapshot.text]).toEqual(['Not while it runs.', 'Not while it runs.']);
    expect([e.undo(), e.chart.blocks[0].x]).toEqual([false, 10]);
  });

  it('changes nothing when it is read-only, also not by a dispatched edit', () => {
    const e = make({ readonly: true });
    const edit: FlowEdit = { name: 'remove', path: [], patches: [{ of: 'connection', before: chart.connections[0], at: 0, to: -1 }] };
    expect([e.move(['a'], 5, 5), e.add('process'), e.dispatch(edit), e.undo()]).toEqual([false, null, false, false]);
    expect(e.chart).toBe(chart);
    e.configure({ readonly: false });
    expect(e.dispatch(edit)).toBe(true);
    expect(e.chart.connections).toHaveLength(1);
  });

  it('forgets its history when another document is loaded', () => {
    const e = make();
    e.move(['a'], 10, 0);
    e.load({ version: 1, blocks: [], connections: [] });
    expect([e.snapshot.canUndo, e.undo(), e.chart.blocks]).toEqual([false, false, []]);
  });

  it('makes one undo step of moves by key, until the key is let go', () => {
    const e = make();
    e.move(['a'], 10, 0, 'move:a');
    e.move(['a'], 10, 0, 'move:a');
    e.seal();
    e.move(['a'], 10, 0, 'move:a');
    e.undo();
    expect(e.chart.blocks[0].x).toBe(20);
    e.undo();
    expect(e.chart.blocks[0].x).toBe(0);
  });
});

describe('FlowEditor: connections', () => {
  it('refuses what cannot be, and says why', () => {
    const e = make({ loops: false });
    const m = e.messages.refused;
    expect(e.mayConnect({ block: 'a', port: 'in' }, { block: 'c', port: 'in' })).toBe(m.direction);
    expect(e.mayConnect({ block: 'a', port: 'out' }, { block: 'b', port: 'in' })).toBe(m.double);
    expect(e.mayConnect({ block: 'a', port: 'out' }, { block: 'c', port: 'in' })).toBe(m.limit);
    expect(e.mayConnect({ block: 'c', port: 'out' }, { block: 'a', port: 'in' })).toBe(m.loop);
    expect(e.mayConnect({ block: 'c', port: 'out' }, { block: 'x', port: 'in' })).toBe(m.missing);
    e.configure({ loops: true });
    expect(e.connect({ block: 'c', port: 'out' }, { block: 'a', port: 'in' })).toBe(true);
  });

  it("asks the app's own rule with both blocks", () => {
    const e = make({ canConnect: (from: { block: { id: string } }, to: { block: { id: string } }) => to.block.id !== 'd' || `Not from ${from.block.id}.` });
    expect(e.connect({ block: 'c', port: 'out' }, { block: 'd', port: 'in' })).toBe(false);
    expect(e.snapshot.notice).toBe('Not from c.');
  });

  it('takes the label of the exit, and goes through the targets by key', () => {
    const e = make();
    e.setMode({ type: 'connect', from: { block: 'd', port: 'yes' }, target: null });
    e.stepTarget(1);
    e.stepTarget(1);
    const { mode } = e.snapshot;
    expect(mode.type === 'connect' && mode.target).toEqual({ block: 'b', port: 'in' });
    expect(e.finish({ block: 'c', port: 'in' })).toBe(true);
    expect(e.chart.connections.at(-1)).toMatchObject({ from: { block: 'd', port: 'yes' }, to: { block: 'c', port: 'in' }, label: 'yes' });
    expect(e.snapshot.mode.type).toBe('idle');
  });

  it('puts a block into a connection as one step', () => {
    const e = make();
    const id = e.insertOn('c1', { kind: 'process' });
    expect(e.chart.connections.map((c) => [c.from.block, c.to.block])).toEqual([['a', id], ['b', 'c'], [id, 'b']]);
    e.undo();
    expect(e.chart).toEqual(chart);
    expect(e.insertOn('c1', { block: 'c', x: 0, y: 0 })).toBeNull();
    expect(e.insertOn('c1', { block: 'd', x: 0, y: 0 })).toBe('d');
  });

  it('moves an end, and takes connections along when a port goes', () => {
    const e = make();
    expect(e.reconnect('c2', 'to', { block: 'd', port: 'in' })).toBe(true);
    expect(e.chart.connections[1].to.block).toBe('d');
    e.setPorts('b', [{ id: 'in', side: 'top', direction: 'in' }]);
    expect(e.chart.connections.map((c) => c.id)).toEqual(['c1']);
  });
});

describe('FlowEditor: the rest', () => {
  it('gives a pasted copy its own ids and a place beside the original', () => {
    const e = make();
    const text = e.copy(['a', 'b']);
    e.paste(text);
    e.paste(text);
    expect(e.chart.blocks).toHaveLength(8);
    expect(e.chart.connections).toHaveLength(4);
    expect(new Set(e.chart.blocks.map((b) => `${b.x} ${b.y}`)).size).toBe(8);
    expect(e.paste('hello')).toBe(false);
    expect(e.snapshot.notice).toBe(e.messages.notAChart);
  });

  it('shows a folded group as one block, and goes into a sub-chart and back', () => {
    const e = make();
    const g = e.group('Both', ['a', 'b'])!;
    e.fold(g, true);
    expect(e.scene.nodes.map((n) => n.id).sort()).toEqual(['c', 'd', g].sort());
    expect(e.snapshot.focus).toBe(g);
    e.open('c');
    expect([e.snapshot.path, e.level.blocks.length]).toEqual([['c'], 0]);
    const id = e.add('process', { x: 0, y: 0 });
    e.goToLevel([]);
    expect(e.snapshot.focus).toBe('c');
    // Undo goes to where the change was.
    e.undo();
    expect(e.snapshot.path).toEqual(['c']);
    e.redo();
    e.goToLevel([]);
    expect(e.find('process').some((f) => f.id === id && f.path[0] === 'c')).toBe(true);
    e.goTo('a');
    expect(e.snapshot.selection.blocks).toEqual([g]);
  });

  it('names a block by what it is and where it leads', () => {
    const e = make();
    e.connect({ block: 'd', port: 'yes' }, { block: 'c', port: 'in' });
    expect(e.nameOf('d')).toBe('Decision, D, yes to C');
    e.configure({ messages: { block: (kind: string) => `[${kind}]` } });
    expect(e.nameOf('d')).toBe('[Decision]');
  });

  it('selects, relates, aligns and distributes', () => {
    const e = make();
    e.select({ blocks: ['b'] });
    e.selectRelated('after');
    expect(e.snapshot.selection.blocks).toEqual(['b', 'c']);
    e.select({ blocks: ['b'] }, 'toggle');
    expect(e.snapshot.selection.blocks).toEqual(['c']);
    e.align('left', ['a', 'd']);
    expect(e.chart.blocks[3].x).toBe(0);
    e.remove({ blocks: ['c'], connections: [] });
    expect(e.snapshot.selection.blocks).toEqual([]);
  });

  it('marks without a render, and tells who listens', () => {
    const e = make();
    const renders = vi.fn();
    const marks = vi.fn();
    e.subscribe(renders);
    e.onMark(marks);
    e.mark({ active: ['a'] });
    e.mark({ errors: { b: 'No pin' } });
    expect(marks).toHaveBeenLastCalledWith({ active: ['a'], errors: { b: 'No pin' } });
    expect(renders).not.toHaveBeenCalled();
  });

  it('routes after a change as if everything were routed anew', () => {
    const e = new FlowEditor({ chart: Object.values(TEN_CHARTS)[2], layout: layeredLayout });
    e.arrange();
    const id = e.chart.blocks[1].id;
    e.move([id], 130, 40);
    const fresh = new FlowEditor({ chart: e.chart });
    expect(e.scene.edges.map((x) => e.lineOf(x).d)).toEqual(fresh.scene.edges.map((x) => fresh.lineOf(x).d));
  });

  it('offers what can be done, and every command does something', () => {
    const all = (commands: readonly FlowCommand[]): FlowCommand[] => commands.flatMap((c) => (c.items ? all(c.items) : [c]));
    const selections = [{ blocks: [], connections: [] }, { blocks: ['b'], connections: [] }, { blocks: ['a', 'b', 'c'], connections: [] }, { blocks: [], connections: ['c1'] }];
    selections.forEach((selection) => {
      [false, true].forEach((list) => {
        const ids = all(flowCommands(make({ layout: layeredLayout }), selection, { list })).map((c) => c.id);
        ids.forEach((_, i) => {
          const e = make({ layout: layeredLayout });
          e.setSize(800, 600);
          e.select(selection);
          const command = all(flowCommands(e, selection, { list }))[i];
          expect(command.label, command.id).toBeTruthy();
          expect(!!command.run || !!command.ask, command.id).toBe(true);
          command.run?.();
        });
      });
    });
    const e = make({ readonly: true });
    expect(flowCommands(e, { blocks: ['b'], connections: [] }).map((c) => c.id)).not.toContain('remove');
    const g = make();
    const id = g.group('G', ['a', 'b'])!;
    expect(groupCommands(g, id).map((c) => c.id)).toEqual(['text', 'fold', 'ungroup']);
  });
});

describe('parseFlowChart', () => {
  it('takes what was written', () => {
    expect(parseFlowChart(JSON.stringify(chart)).chart).toEqual(chart);
  });

  it('says what is wrong, and repairs nothing in silence', () => {
    const codes = (value: unknown) => parseFlowChart(value).problems.map((p) => p.code);
    expect(codes('{')).toEqual(['not-a-chart']);
    expect(codes({ version: 9, blocks: [], connections: [] })).toEqual(['unknown-version']);
    expect(codes({ ...chart, blocks: [...chart.blocks, block('a', 0, 0)] })).toContain('double-id');
    expect(codes({ ...chart, connections: [line('x', 'a', 'gone')] })).toContain('unknown-block');
    expect(codes({ ...chart, blocks: [block('a', Number.NaN, 0)], connections: [] })).toContain('bad-value');
    expect(codes({ ...chart, groups: [{ id: 'g', label: '', parent: 'g' }] })).toContain('group-in-itself');
    expect(parseFlowChart({ version: 9 }).chart).toBeNull();
  });
});
