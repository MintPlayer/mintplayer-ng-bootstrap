/**
 * The instructions a handle the consumer renders is described by (#483 D3: one channel, the
 * `aria-describedby` node). A directive has no template to put it in, so the engine keeps one node per
 * distinct text at the end of `<body>`: lists with the same messages share it, and a list in another
 * language gets its own. Client only. It is a closed popover, so it is not rendered but still names a
 * description, and the keyboard hint (`attachSortableHint`) can open it.
 */
const HELP_ATTR = 'data-mp-sortable-help';
/** The instructions node's class, in every way in: the group's sheet styles the open hint. */
export const SORTABLE_HELP_CLASS = 'sortable-help';
let counter = 0;

export function sortableHelpNode(doc: Document, text: string): HTMLElement | null {
  if (!doc.body || !text) return null;
  const existing = [...doc.querySelectorAll<HTMLElement>(`[${HELP_ATTR}]`)].find((node) => node.textContent === text);
  if (existing) return existing;
  const node = doc.createElement('div');
  node.id = `mp-sortable-help-${++counter}`;
  node.className = SORTABLE_HELP_CLASS;
  node.setAttribute('popover', 'manual');
  node.setAttribute('data-mps', 'sortable');
  node.setAttribute(HELP_ATTR, '');
  node.textContent = text;
  doc.body.append(node);
  return node;
}

export function sortableHelpId(doc: Document, text: string): string | null {
  return sortableHelpNode(doc, text)?.id ?? null;
}
