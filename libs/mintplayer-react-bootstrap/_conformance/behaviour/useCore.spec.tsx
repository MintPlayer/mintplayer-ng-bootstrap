import * as React from 'react';
import { act, startTransition, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { describe, expect, it } from 'vitest';

import type { ComponentCore, CoreApi } from '@mintplayer/ui-core/component';
import { useCore } from '@mintplayer/react-bootstrap/machine';

import { render } from './harness';

/**
 * React can render a component without an update it already has: one of a lower priority waits. In a page hydrated
 * inside a Suspense boundary that is every write a core makes while it attaches (found with #511: a dock whose pane
 * hosts disappeared, so it showed no content). Such a render must not become the state the next write builds on.
 */
interface State {
  readonly hosts: number;
  readonly other: number;
}

let api: CoreApi<object, State, Record<never, never>>;

const CORE: ComponentCore<object, State, State> = {
  state: () => ({ hosts: 0, other: 0 }),
  view: ({ state }) => state,
  attach: (attached) => {
    api = attached;
  },
};

let renderParent: (count: number) => void;

function Probe() {
  const rootRef = useRef<HTMLDivElement>(null);
  const { props } = useCore(CORE, {}, { idPrefix: 'probe', rootRef, emit: () => undefined });
  return <div ref={rootRef} className="probe">{`${props.hosts}/${props.other}`}</div>;
}

function Parent() {
  const [count, setCount] = useState(0);
  renderParent = setCount;
  return (
    <section data-count={count}>
      <Probe />
    </section>
  );
}

describe('useCore', () => {
  it('keeps a write that a more urgent render skipped, when the next write comes', async () => {
    const host = await render(<Parent />);
    await act(async () => {
      startTransition(() => api.setState({ hosts: 5 }));
      flushSync(() => renderParent(1));
      // The urgent render was drawn without the write…
      expect(host.querySelector('.probe')!.textContent).toBe('0/0');
      // …but the core has made it.
      expect(api.state().hosts).toBe(5);
      api.setState({ other: 1 });
    });
    expect(host.querySelector('.probe')!.textContent).toBe('5/1');
  });
});
