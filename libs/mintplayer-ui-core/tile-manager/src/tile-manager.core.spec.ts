import { hostCore } from '../../_conformance/host-core';
import { tileManagerCore, type TileManagerComponentInputs } from './tile-manager.core';

const inputs = (o: Partial<TileManagerComponentInputs> = {}): TileManagerComponentInputs =>
  ({ tiles: [], maxColumns: 6, minColumnWidth: 200, gap: 8, ...o }) as TileManagerComponentInputs;

const microtasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('tileManagerCore', () => {
  afterEach(() => document.body.replaceChildren());

  it('reports a change made while rendering through the attach that owns the machine by then (#498)', async () => {
    // An input pushed while rendering reports after the render. React StrictMode and a moved Lit element tear
    // the attach down and attach the same element again in between: the report must reach the new attach,
    // since the old one writes nothing any more.
    const h = hostCore(tileManagerCore, inputs());
    h.attach(false);
    h.state().machine.measure(1000);
    const first = h.events('columnCountChange').at(-1)!;
    expect(first.columnCount).toBeGreaterThan(2);

    h.setInputs({ maxColumns: 2 }); // synced into the machine: its report waits for a microtask
    h.detach();
    h.attach(false);
    await microtasks();

    expect(h.events('columnCountChange').at(-1)).toEqual({ columnCount: 2, previous: first.columnCount });
    h.dispose();
  });
});
