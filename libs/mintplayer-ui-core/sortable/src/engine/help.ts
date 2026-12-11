/**
 * The instructions a handle the consumer renders is described by (#483 D3: one channel, the
 * `aria-describedby` node). A directive has no template to put it in, so the engine keeps one hidden
 * node per distinct text at the end of `<body>`: lists with the same messages share it, and a list in
 * another language gets its own. Client only. `hidden` content still names a description.
 */
const HELP_ATTR = 'data-mp-sortable-help';
let counter = 0;

export function sortableHelpId(doc: Document, text: string): string | null {
  if (!doc.body || !text) return null;
  const existing = [...doc.querySelectorAll<HTMLElement>(`[${HELP_ATTR}]`)].find((node) => node.textContent === text);
  if (existing) return existing.id;
  const node = doc.createElement('div');
  node.id = `mp-sortable-help-${++counter}`;
  node.hidden = true;
  node.setAttribute(HELP_ATTR, '');
  node.textContent = text;
  doc.body.append(node);
  return node.id;
}
