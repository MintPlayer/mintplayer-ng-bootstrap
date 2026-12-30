import { layeredLayout } from '@mintplayer/ui-core/flowchart-layout';
import { connectionCommands, flowCommands, groupCommands, type FlowCommand } from './commands';
import { FlowEditor, type FlowEditorOptions } from './editor';
import type { FlowChart } from './types';

const chart: FlowChart = {
  version: 1,
  blocks: ['a', 'b', 'c'].map((id, i) => ({ id, kind: i === 2 ? 'decision' : 'process', x: 0, y: i * 160, width: 160, height: 80, text: id.toUpperCase() })),
  connections: [{ id: 'c1', from: { block: 'a', port: 'out' }, to: { block: 'b', port: 'in' } }],
};
const editor = (more: FlowEditorOptions = {}) => new FlowEditor({ chart, ...more });
const find = (commands: readonly FlowCommand[], ...ids: string[]): FlowCommand => {
  const [id, ...rest] = ids;
  const found = commands.find((c) => c.id === id);
  if (!found) throw new Error(`No ${id} in ${commands.map((c) => c.id).join()}`);
  return rest.length ? find(found.items ?? [], ...rest) : found;
};

describe('the commands of a connection', () => {
  const run = (e: FlowEditor, ...ids: string[]) => find(connectionCommands(e, 'c1'), ...ids).run!();
  it('draw it otherwise, and take its bends away', () => {
    const e = editor();
    run(e, 'line', 'line:curved');
    expect(e.chart.connections[0].line).toBe('curved');
    expect(find(connectionCommands(e, 'c1'), 'line', 'line:curved').checked).toBe(true);
    e.setConnection('c1', { waypoints: [{ x: 10, y: 10 }] });
    run(e, 'unbend');
    expect(e.chart.connections[0].waypoints).toBeUndefined();
  });

  it('start what the pointer or the keyboard ends', () => {
    const e = editor();
    run(e, 'end');
    expect(e.snapshot.mode).toMatchObject({ type: 'reconnect', end: 'to' });
    run(e, 'start');
    expect(e.snapshot.mode).toMatchObject({ type: 'reconnect', end: 'from' });
    run(e, 'bend');
    expect(e.snapshot.mode).toEqual({ type: 'bend', connection: 'c1' });
    run(e, 'text');
    expect(e.snapshot.editing).toEqual({ of: 'connection', id: 'c1' });
  });

  it('go to its ends, which is all that a read-only chart offers', () => {
    const e = editor({ readonly: true });
    expect(connectionCommands(e, 'c1').map((c) => c.id)).toEqual(['source', 'target']);
    run(e, 'target');
    expect(e.snapshot.focus).toBe('b');
    run(e, 'source');
    expect(e.snapshot.focus).toBe('a');
    expect(connectionCommands(e, 'nothing')).toEqual([]);
  });

  it('put a block in it', () => {
    const e = editor();
    find(connectionCommands(e, 'c1'), 'insert').items![0].run!();
    expect([e.chart.blocks.length, e.chart.connections.length]).toEqual([4, 2]);
  });
});

describe('the commands of a group', () => {
  it('rename, fold, unfold and take apart', () => {
    const e = editor();
    const g = e.group('Both', ['a', 'b'])!;
    find(groupCommands(e, g), 'text').run!();
    expect(e.snapshot.editing).toEqual({ of: 'group', id: g });
    find(groupCommands(e, g), 'fold').run!();
    expect(e.chart.groups![0].folded).toBe(true);
    find(flowCommands(e, { blocks: [g], connections: [] }), 'unfold').run!();
    expect(e.chart.groups![0].folded).toBeFalsy();
    find(groupCommands(e, g), 'ungroup').run!();
    expect(e.chart.groups).toBeUndefined();
    expect(groupCommands(editor({ readonly: true }), g)).toEqual([]);
  });
});

describe('the commands of a block', () => {
  it('add after it, by exit when it has more than one, and open its sub-chart', () => {
    const e = editor();
    const of = (id: string) => flowCommands(e, { blocks: [id], connections: [] });
    const [yes, no] = find(of('c'), 'next').items!;
    expect([yes, no].every((i) => i.items!.length > 0)).toBe(true);
    yes.items![0].run!();
    expect(e.chart.connections.at(-1)!.from).toEqual({ block: 'c', port: 'yes' });
    find(of('b'), 'next').items![0].run!();
    expect(e.chart.connections.at(-1)!.from.block).toBe('b');
    find(of('a'), 'subchart').run!();
    expect(e.snapshot.path).toEqual(['a']);
  });
});

describe('the editor', () => {
  it('replaces the chart in one step that can be undone, arranged when asked', () => {
    const e = editor({ layout: layeredLayout });
    const next: FlowChart = { version: 1, blocks: chart.blocks.map((b) => ({ ...b, x: 0, y: 0 })), connections: chart.connections };
    expect(e.replace(next, { arrange: true })).toBe(true);
    expect(new Set(e.chart.blocks.map((b) => `${b.x} ${b.y}`)).size).toBe(3);
    e.undo();
    expect(e.chart).toEqual(chart);
  });

  it('reports lanes, and an edit that another editor can apply', () => {
    const e = editor();
    const other = editor();
    e.onEdit((edit) => other.dispatch(JSON.parse(JSON.stringify(edit))));
    e.setLanes({ direction: 'vertical', items: [{ id: 'l1', label: 'Shop', size: 300 }] });
    e.group('Both', ['a', 'b']);
    expect(e.chart.lanes!.items[0].label).toBe('Shop');
    expect(other.chart).toEqual(e.chart);
    e.setLanes(null);
    expect(e.chart.lanes).toBeUndefined();
  });

  it('refuses a new end that does not fit, says when nothing fits, and knows what is not there', () => {
    const e = editor();
    e.connect({ block: 'c', port: 'yes' }, { block: 'b', port: 'in' });
    expect(e.reconnect('c1', 'to', { block: 'b', port: 'out' })).toBe(false);
    expect(e.snapshot.notice).toBe(e.messages.refused.direction);
    expect([e.reconnect('no', 'to', { block: 'c', port: 'in' }), e.fold('no', true), e.setGroupLabel('no', 'x')]).toEqual([false, false, false]);
    const strict = editor({ canConnect: () => 'No.' });
    strict.setMode({ type: 'connect', from: { block: 'c', port: 'yes' }, target: null });
    strict.stepTarget(1);
    expect(strict.snapshot.notice).toBe(strict.messages.noTarget);
  });
});
