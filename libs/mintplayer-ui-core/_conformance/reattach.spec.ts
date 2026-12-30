import type { ComponentCore } from '../component/src/component';
import { hostCore } from './host-core';
import { hierarchyChartCore } from '../charts/hierarchy/src/hierarchy.core';
import { codeSnippetCore } from '../code-snippet/src/code-snippet.core';
import { fileUploadCore } from '../file-upload/src/file-upload.core';
import { dockCore } from '../dock/src/dock.core';
import { flowchartCore } from '../flowchart/src/flowchart.core';
import { flowchartOutlineCore } from '../flowchart/src/flowchart-parts.core';
import { otpInputCore } from '../otp-input/src/otp-input.core';
import { placeholderCore } from '../placeholder/src/placeholder.core';
import { priorityNavCore } from '../priority-nav/src/priority-nav.core';
import { queryBuilderCore } from '../query-builder/src/query-builder.core';
import { themeToggleCore } from '../theming/src/theme-toggle.core';
import { toastCore } from '../toast/src/toast.core';
import { treeSelectCore } from '../tree-select/src/tree-select.core';
import { typeaheadCore } from '../typeahead/src/typeahead.core';

/**
 * An attach owns its timers, frames, requests and gestures, and the state they would have cleared (#498, the
 * CoreApi lifetime). When the attach is torn down, the work goes, so the state must too: React StrictMode
 * (mount, unmount, mount) and a moved Lit element attach the same element again with the state they left, and
 * nothing would ever clear a revealed digit, a "Copied" toast or a spinner. Each row puts a core in its
 * transient state, tears the attach down, and attaches the same element again.
 */
interface Row {
  readonly name: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly core: ComponentCore<any, any, any, any, any, any, any>;
  readonly inputs?: object;
  /** Markup the attach looks up. */
  readonly html?: string;
  /** What the attach's own work left behind. */
  readonly transient: object;
  /** What the state must say once the attach is gone. */
  readonly idle: object;
}

const rows: readonly Row[] = [
  { name: 'otp-input: a revealed character', core: otpInputCore, html: '<input>', transient: { revealed: 2 }, idle: { revealed: null } },
  { name: 'code-snippet: the Copied toast', core: codeSnippetCore, inputs: { code: '' }, transient: { copied: true }, idle: { copied: false } },
  {
    name: 'typeahead: an open list, a search in flight and its announcement',
    core: typeaheadCore,
    html: '<input>',
    transient: { open: true, status: 'loading', items: [{ id: 1, label: 'One' }], activeIndex: 0, announcement: '1 result' },
    idle: { open: false, status: 'idle', items: [], activeIndex: -1, announcement: '' },
  },
  { name: 'toast: a fade in', core: toastCore, inputs: { visible: true }, transient: { phase: 'entering' }, idle: { phase: 'shown' } },
  { name: 'toast: a fade out', core: toastCore, inputs: { visible: false }, transient: { phase: 'leaving' }, idle: { phase: 'hidden' } },
  { name: 'hierarchy: lazy loads in flight', core: hierarchyChartCore, transient: { loading: ['a', 'b'] }, idle: { loading: [] } },
  { name: 'priority-nav: the open More panel (#512)', core: priorityNavCore, inputs: { items: [] }, transient: { open: true }, idle: { open: false } },
  { name: 'tree-select: a request in flight', core: treeSelectCore, transient: { loading: true }, idle: { loading: false } },
  { name: 'query-builder: a drag', core: queryBuilderCore, transient: { dragging: true }, idle: { dragging: false } },
  { name: 'theme-toggle: an announcement', core: themeToggleCore, transient: { announcement: 'Dark mode' }, idle: { announcement: '' } },
  { name: 'file-upload: a folder being read (#517)', core: fileUploadCore, inputs: { files: [] }, transient: { reading: 2 }, idle: { reading: 0 } },
  {
    name: 'flowchart: an open menu and an announcement (#187)',
    core: flowchartCore,
    inputs: { chart: null, editor: null, kinds: null, layout: null, viewOnly: false, messages: {}, wheel: 'focus', controls: true },
    html: '<div class="flow-surface"><div class="flow-scene"></div></div>',
    transient: { menu: { serial: 1, title: '', items: [], x: 0, y: 0, size: null }, said: 'Moved' },
    idle: { menu: null, said: '' },
  },
  {
    name: 'flowchart-outline: a text being typed (#187)',
    core: flowchartOutlineCore,
    inputs: { editor: null },
    transient: { renaming: { of: 'block', id: 'a' } },
    idle: { renaming: null },
  },
  { name: 'placeholder: the loaded message', core: placeholderCore, transient: { message: 'Loaded' }, idle: { message: '' } },
];

const pick = (state: object, keys: object) => Object.fromEntries(Object.keys(keys).map((key) => [key, (state as Record<string, unknown>)[key]]));

describe('an attach takes its transient state with it (React StrictMode, a moved Lit element)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it.each(rows)('$name', ({ core, inputs, html, transient, idle }) => {
    const host = document.createElement('div');
    host.innerHTML = html ?? '';
    const hosted = hostCore(core, inputs ?? {}, { host });
    hosted.attach(false).setState(transient);

    hosted.detach();
    expect(pick(hosted.state(), idle)).toEqual(idle);

    hosted.attach(false);
    expect(pick(hosted.state(), idle)).toEqual(idle);
    hosted.dispose();
  });

  it('dock: the visuals of a pane drag and of a floating window resize', () => {
    const host = document.createElement('div');
    const hosted = hostCore(dockCore, { panes: [] } as never, { host });
    const api = hosted.attach(false);
    api.setState({
      visual: {
        ...api.state().visual,
        headerDrag: { path: '0', pane: 'a', index: 0, width: 80 },
        indicator: { x: 0, y: 0, width: 10, height: 10, z: 1 },
        draggingFloating: 0,
        edgeGuides: true,
        resizingFloating: { index: 0, edge: 'e' },
      },
    } as never);

    hosted.detach();

    const { headerDrag, indicator, draggingFloating, edgeGuides, resizingFloating } = hosted.state().visual;
    expect({ headerDrag, indicator, draggingFloating, edgeGuides, resizingFloating }).toEqual({
      headerDrag: null,
      indicator: null,
      draggingFloating: null,
      edgeGuides: false,
      resizingFloating: null,
    });
    hosted.dispose();
  });

  it('dock: an open pane menu (#507), with nothing left to close it', () => {
    const host = document.createElement('div');
    const hosted = hostCore(dockCore, { panes: [] } as never, { host });
    const api = hosted.attach(false);
    api.setState({ visual: { ...api.state().visual, menu: { pane: 'a', x: 0, y: 0, active: 0 } } } as never);

    hosted.detach();

    expect(hosted.state().visual.menu).toBeNull();
    hosted.dispose();
  });
});
