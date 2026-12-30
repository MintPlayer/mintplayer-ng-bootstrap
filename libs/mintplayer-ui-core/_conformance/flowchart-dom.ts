/** The flowchart's templates for core specs: the slice of the DOM that the cores touch, re-rendered as a front does it. */
import type { FlowMenuView } from '../flowchart/src/menu';
import type { FlowchartView } from '../flowchart/src/view';
import { applyBag, el } from './host-core';

/** Writes `next` over what stands in `parent`, keeping each node that is still there: what a front's render does. */
export const keep = (parent: Element, next: readonly Node[]): void => {
  const keyOf = (n: Node) => (n instanceof Element ? ['data-flow-id', 'data-flow-line', 'data-flow-item-id', 'data-flow-menu', 'data-flow-group', 'data-flow-grip', 'data-flow-command', 'data-flow-kind'].map((a) => n.getAttribute(a)).find(Boolean) ?? n.classList[0] ?? '' : '') + n.nodeName;
  const old = [...parent.childNodes];
  const kept = next.map((n) => {
    const at = old.findIndex((o) => keyOf(o) === keyOf(n));
    if (at < 0) return n;
    const [node] = old.splice(at, 1);
    if (node instanceof Element && n instanceof Element) {
      [...n.attributes].filter((a) => node.getAttribute(a.name) !== a.value).forEach((a) => node.setAttribute(a.name, a.value));
      // What the core writes by itself (styles, marks) stays, as with a front that compares bags.
      [...node.attributes].filter((a) => /^(aria-|disabled$|tabindex$)/.test(a.name) && !n.hasAttribute(a.name)).forEach((a) => node.removeAttribute(a.name));
      keep(node, [...n.childNodes]);
    } else if (node.nodeValue !== n.nodeValue) node.nodeValue = n.nodeValue;
    return node;
  });
  old.forEach((o) => o.remove());
  kept.forEach((n, i) => parent.childNodes[i] !== n && parent.insertBefore(n, parent.childNodes[i] ?? null));
};

export const menuEl = (menu: FlowMenuView) => el('div', menu.bag, ...menu.items.map((i) => el('button', i.bag, i.text)), ...(menu.size?.fields.map((f) => { const field = el('input', f.input) as HTMLInputElement; field.value = f.value; return field; }) ?? []), menu.size && el('button', menu.size.done));
export const markup = ({ view }: { view: FlowchartView }, host: HTMLElement): void => {
  applyBag(host, view.root);
  const svg = (tag: string, bag: Parameters<typeof applyBag>[1]) => applyBag(document.createElementNS('http://www.w3.org/2000/svg', tag), bag);
  const surface = el('div', view.surface, el('div', view.scene,
    ...[...view.bands, ...view.frames].map((f) => el('div', f.bag, f.fold && el('button', f.fold), el('div', f.head, f.label))),
    ...view.blocks.map((b) => { const node = el('div', b.bag, el('div', b.textBag, b.text)); node.append(svg('path', b.outline)); return node; }),
    ...view.lines.map((l) => { const g = svg('g', l.bag); g.append(svg('path', l.path), svg('path', l.head), ...(l.label ? [svg('text', l.label)] : [])); return g; }),
    ...view.adds.map((a) => el('button', a.bag)),
    ...view.grips.map((g) => el('span', g.bag)),
    ...[view.guides, view.draft, view.target, view.ghost, view.rubber].map((bag) => svg('path', bag)),
    view.editing && Object.assign(el('textarea', view.editing.bag), { value: view.editing.value })));
  keep(host, [
    ...(view.toolbar ? [el('div', view.toolbar, ...view.groups.flatMap((g) => g.buttons.map((b) => el('button', b.bag))))] : []),
    ...(view.levels ? [el('nav', view.levels, ...view.crumbs.map((c) => el('button', c.bag, c.text)))] : []),
    surface, ...(view.notice ? [el('div', view.notice, view.noticeText, view.cancel && el('button', view.cancel, view.cancelText))] : []), el('div', view.markText), ...(view.menu ? [menuEl(view.menu)] : []),
  ]);
};
