import type { FlowBlock, FlowChart, FlowConnection } from '@mintplayer/ui-core/flowchart';

/**
 * The ten charts that the layout is judged by (PRD #187, S4), fixed before the layout was written. One line per
 * connection: `block.exit > block`, and a block's kind and text where it is first named: `id:kind:text`.
 */
const SIZES: Record<string, readonly [number, number]> = { terminator: [160, 48], decision: [180, 100], database: [160, 80], document: [160, 72], connector: [48, 48] };

export function chartOf(lines: string, extra: Partial<Pick<FlowChart, 'groups' | 'lanes'>> & { in?: Record<string, readonly string[]>; lane?: Record<string, readonly string[]> } = {}): FlowChart {
  const blocks = new Map<string, FlowBlock>();
  const connections: FlowConnection[] = [];
  const owner = (map: Record<string, readonly string[]> | undefined, id: string) => Object.entries(map ?? {}).find(([, ids]) => ids.includes(id))?.[0];
  const named = (part: string) => {
    const [name, kind, ...text] = part.trim().split(':');
    const [id, port] = name.split('.');
    if (!blocks.has(id)) {
      const [width, height] = SIZES[kind] ?? [160, 60];
      const group = owner(extra.in, id);
      const lane = owner(extra.lane, id);
      blocks.set(id, { id, kind: kind || 'process', x: 0, y: 0, width, height, text: text.join(':') || id, ...(group && { group }), ...(lane && { lane }) });
    }
    return { block: id, port };
  };
  lines.split('\n').map((line) => line.trim()).filter(Boolean).forEach((line) => {
    const [from, to] = line.split('>').map(named);
    if (!to) return;
    const port = from.port ?? 'out';
    connections.push({ id: `c${connections.length + 1}`, from: { block: from.block, port }, to: { block: to.block, port: 'in' }, ...(['yes', 'no'].includes(port) && { label: port }) });
  });
  return { version: 1, blocks: [...blocks.values()], connections, groups: extra.groups ?? [], ...(extra.lanes && { lanes: extra.lanes }) };
}

export const TEN_CHARTS: Record<string, FlowChart> = {
  'a straight line': chartOf(`
    s:terminator:Start > a:process:Read the file
    a > b:process:Check it
    b > c:document:Write the report
    c > e:terminator:End`),
  'one decision': chartOf(`
    s:terminator:Start > q:decision:Paid?
    q.yes > a:process:Send it
    q.no > b:process:Remind them
    a > e:terminator:End
    b > f:terminator:Wait a week`),
  'a decision that joins again': chartOf(`
    s:terminator:Start > q:decision:Member?
    q.yes > a:process:Give a discount
    q.no > b:process:Offer membership
    a > c:process:Take the payment
    b > c
    c > e:terminator:End`),
  'nested decisions': chartOf(`
    s:terminator:Start > q:decision:In stock?
    q.yes > r:decision:Paid?
    q.no > o:process:Order it
    r.yes > t:decision:Abroad?
    r.no > w:process:Wait for payment
    t.yes > c:document:Customs form
    t.no > p:process:Pack it
    c > p
    p > e:terminator:Shipped
    o > x:terminator:Back later
    w > x`),
  'blink': chartOf(`
    s:terminator:Start > a:process:Pin 13 high
    a > b:process:Wait 500 ms
    b > c:process:Pin 13 low
    c > d:process:Wait 500 ms
    d > a`),
  'wait for a button': chartOf(`
    s:terminator:Start > i:preparation:Pin 2 is an input
    i > q:decision:Button pressed?
    q.yes > a:process:Pin 13 high
    q.no > q2:process:Wait 10 ms
    q2 > q
    a > b:process:Wait 1 s
    b > c:process:Pin 13 low
    c > q`),
  'count and repeat, a loop in a loop': chartOf(`
    s:terminator:Start > i:preparation:row = 0
    i > q:decision:row < 8?
    q.yes > j:preparation:column = 0
    q.no > e:terminator:End
    j > r:decision:column < 8?
    r.yes > a:process:Light the LED
    a > b:process:column + 1
    b > r
    r.no > c:process:row + 1
    c > q`),
  'a loop with an exit in the middle, and two ends': chartOf(`
    s:terminator:Start > a:manual-input:Ask for the code
    a > q:decision:Right?
    q.yes > o:process:Open the door
    q.no > n:process:Count the attempt
    n > r:decision:Third time?
    r.yes > l:process:Lock the account
    r.no > a
    o > e:terminator:Open
    l > f:terminator:Locked`),
  'a group': chartOf(
    `
    s:terminator:Start > a:data:The order
    a > q:decision:Valid?
    q.yes > b:process:Reserve stock
    q.no > x:terminator:Rejected
    b > c:process:Charge the card
    c > d:database:Save it
    d > e:terminator:Done`,
    { groups: [{ id: 'g', label: 'In one transaction' }], in: { g: ['b', 'c', 'd'] } },
  ),
  'lanes': chartOf(
    `
    s:terminator:Request > a:process:Fill in the form
    a > b:process:Check the budget
    b > q:decision:Enough?
    q.yes > c:process:Place the order
    q.no > r:process:Read the refusal
    c > d:process:Receive it
    d > e:terminator:End
    r > e`,
    {
      lanes: { direction: 'vertical', items: [{ id: 'user', label: 'Employee', size: 300 }, { id: 'boss', label: 'Manager', size: 300 }, { id: 'buyer', label: 'Purchasing', size: 300 }] },
      lane: { user: ['s', 'a', 'r', 'd', 'e'], boss: ['b', 'q'], buyer: ['c'] },
    },
  ),
};
