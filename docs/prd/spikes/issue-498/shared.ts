// What harness.ts and the fronts share (harness.ts awaits a front at the top level, so a front cannot import it).
export const TOOLS = ['select', 'draw', 'modify'];
export const PANES = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  ...Object.fromEntries(TOOLS.map((pane) => [pane, { title: pane, kind: 'tool', size: 'auto' }])),
};

export interface Front {
  /** Mounts the dock with `layout`; `echo` gives every reported layout back, as a two-way binding does. */
  mount(host: HTMLElement, layout: unknown, echo: boolean, reported: (layout: any) => void): void;
  setLayout(layout: unknown): void;
}
