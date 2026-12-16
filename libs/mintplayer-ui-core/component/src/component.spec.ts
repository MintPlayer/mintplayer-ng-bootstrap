import { coreRuntime, defineCore, type CoreApi } from './component';

interface Inputs {
  readonly value: string | null;
}
interface State {
  readonly value: string | null;
  readonly loaded: boolean;
}
interface Events {
  readonly loaded: string;
}
type Api = CoreApi<Inputs, State, Events>;

/**
 * A core whose attach starts a load and keeps the promise's continuation: it writes state, a model and an
 * output when the load resolves, the way the phone input does when its rules arrive.
 */
function loadingCore() {
  const attaches: Api[] = [];
  const loads: (() => void)[] = [];
  const disposerWrites: boolean[] = [];
  const core = defineCore<Inputs, State, object, Events>({
    state: (inputs) => ({ value: inputs.value, loaded: false }),
    view: () => ({}),
    attach: (api) => {
      attaches.push(api);
      new Promise<void>((resolve) => loads.push(resolve)).then(() => {
        api.setState({ loaded: true, value: '+32470123456' });
        api.emit('loaded', 'be');
      });
      return () => {
        // The disposer itself may still tidy its own state.
        api.setState({ loaded: false });
        disposerWrites.push(!api.signal.aborted);
      };
    },
  });
  let inputs: Inputs = { value: null };
  let state: State = { value: null, loaded: false };
  const writes = { states: [] as State[], emits: [] as unknown[], models: [] as unknown[] };
  const runtime = coreRuntime(core, {
    inputs: () => inputs,
    state: () => state,
    setState: (next) => {
      state = next;
      writes.states.push(next);
    },
    emit: (name, detail) => writes.emits.push([name, detail]),
    models: ['value'],
    writeModel: (name, value) => {
      writes.models.push([name, value]);
      inputs = { ...inputs, [name]: value as string | null };
    },
  });
  runtime.inputs(inputs);
  const host = document.createElement('div');
  const settle = async (index: number) => {
    loads[index]();
    await Promise.resolve();
    await Promise.resolve();
  };
  return { runtime, host, attaches, settle, writes, disposerWrites, state: () => state };
}

describe('coreRuntime: an attach lives until it is torn down', () => {
  it('writes nothing for an attach that was torn down: no state, no model, no output', async () => {
    const c = loadingCore();
    c.runtime.attachTo(c.host);
    c.runtime.dispose();
    const before = { states: c.writes.states.length, emits: c.writes.emits.length, models: c.writes.models.length };

    await c.settle(0);

    expect({ states: c.writes.states.length, emits: c.writes.emits.length, models: c.writes.models.length }).toEqual(before);
  });

  it('aborts the attach signal once the disposer ran, and lets the disposer itself still write', () => {
    const c = loadingCore();
    c.runtime.attachTo(c.host);
    const api = c.attaches[0];
    expect(api.signal.aborted).toBe(false);

    c.runtime.dispose();

    expect(api.signal.aborted).toBe(true);
    expect(c.disposerWrites).toEqual([true]);
    expect(c.writes.states.at(-1)).toEqual({ value: null, loaded: false });
  });

  it('gives a second attach of the same element its own live api; only that attach writes (StrictMode, a moved Lit element)', async () => {
    const c = loadingCore();
    c.runtime.attachTo(c.host);
    c.runtime.dispose();
    c.runtime.attachTo(c.host);
    const [first, second] = c.attaches;
    expect(second).not.toBe(first);
    expect([first.signal.aborted, second.signal.aborted]).toEqual([true, false]);

    await c.settle(0);
    expect(c.state().loaded).toBe(false);
    expect(c.writes.emits).toEqual([]);

    await c.settle(1);
    expect(c.state()).toEqual({ value: '+32470123456', loaded: true });
    expect(c.writes.models).toEqual([['value', '+32470123456']]);
    expect(c.writes.emits).toEqual([['loaded', 'be']]);
  });
});
