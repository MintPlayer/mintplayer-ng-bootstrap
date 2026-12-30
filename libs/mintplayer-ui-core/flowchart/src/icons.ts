/** The toolbar's icons, 16 × 16. Written here, so the library brings no icon font or package. */
const icon = (paths: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;

export const FLOW_ICONS = {
  undo: icon('<path d="M3 6h6.5a3.5 3.5 0 0 1 0 7H6M3 6l3-3M3 6l3 3"/>'),
  redo: icon('<path d="M13 6H6.5a3.5 3.5 0 0 0 0 7H10M13 6l-3-3M13 6l-3 3"/>'),
  zoomOut: icon('<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14M5 7h4"/>'),
  zoomIn: icon('<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14M5 7h4M7 5v4"/>'),
  fit: icon('<path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/>'),
  arrange: icon('<rect x="5.5" y="1.5" width="5" height="3.5"/><rect x="1.5" y="11" width="5" height="3.5"/><rect x="9.5" y="11" width="5" height="3.5"/><path d="M8 5v3M4 11V8h8v3"/>'),
  several: icon('<path d="M2 2h2M7 2h2M12 2h2v2M14 7v2M14 12v2h-2M9 14H7M4 14H2v-2M2 9V7M2 4V2"/>'),
  text: icon('<path d="M3 4V2.5h10V4M8 2.5v11M6 13.5h4"/>'),
  connect: icon('<circle cx="3.5" cy="12.5" r="2"/><path d="M5 11 12.5 3.5M8.5 3h4.5v4.5"/>'),
  next: icon('<rect x="4.5" y="1.5" width="7" height="4"/><path d="M8 5.5v3M8 10v5M5.5 12.5h5"/>'),
  remove: icon('<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.7 6.5v4.5M9.3 6.5v4.5"/>'),
  more: icon('<path d="M3 8h.01M8 8h.01M13 8h.01" stroke-width="2.6"/>'),
} as const;

export type FlowIcon = keyof typeof FLOW_ICONS;
