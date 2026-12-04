// The dock manager is generated from @mintplayer/ui-core/dock (PRD #437 D10).
export * from './generated';
// Open and close panes by name (#474 D15): pure functions over the layout, the same in every front.
export {
  DOCK_LABELS,
  EMPTY_DOCK_LAYOUT,
  closeDockPane,
  closeDockPanes,
  dockOpenPanes,
  isDockPaneOpen,
  mergeDockLabels,
  openDockPane,
} from '@mintplayer/ui-core/dock';
export type {
  DockClosedPane,
  DockFloatingPaneBounds,
  DockFloatingStackLayout,
  DockLabels,
  DockLayout,
  DockLayoutInput,
  DockLayoutNode,
  DockLayoutSnapshot,
  DockPaneActivatedEventDetail,
  DockPaneAnchor,
  DockPaneKind,
  DockPaneOptions,
  DockPanesClosedEventDetail,
  DockPanesOptions,
  DockSplitNode,
  DockStackNode,
  DockToolbarRow,
  DockToolbarTrays,
  DockTraySide,
  DockTraySlot,
} from '@mintplayer/ui-core/dock';
