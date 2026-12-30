// React: a function component the hand-written front renders. Props arrive as
// declared; named slots as `slots.<name>` (a node, or a render function for a
// scoped slot), the default slot as `children`. The root element also takes
// the consumer's `className` / `attrs` and the `rootRef`.
import { rewrite } from './expressions.mjs';
import { BODY_TARGET, GENERATOR, NATIVE_TAGS, NODE, PROP, TAG, TemplateError, VOID_TAGS, checkElement, directive, groupChains, meaningful, renderedChildren, parseFor, refName, renderedProps, rootElement, attrsTarget, composedUse, contentSlotUse, instanceStyleUse, partialUse, slotArgs, slotName, teleportTarget } from './source.mjs';

const RENAME = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', autocomplete: 'autoComplete', maxlength: 'maxLength', colspan: 'colSpan', rowspan: 'rowSpan' };
const FORM_TAGS = new Set(['input', 'select', 'textarea']);

/** A ref on elements of different tags. */
const MIXED = '*';

/** Each ref name's element tags, over the whole template. */
function refTags(node, map = new Map()) {
  const ref = node.type === NODE.ELEMENT ? refName(node) : null;
  if (ref) map.set(ref, (map.get(ref) ?? new Set()).add(node.tag));
  (node.children ?? []).forEach((child) => refTags(child, map));
  return map;
}

const eventProp = (name) => 'on' + name.split('-').map((part) => part[0].toUpperCase() + part.slice(1)).join('');

export function emitReact(src, { generator = GENERATOR, runtime, partials, components } = {}) {
  if (!runtime) throw new Error('emitReact: options.runtime must name the module that exports reactProps / reactFormProps');
  const ctx = { src, locals: new Set(), refs: new Map(), uses: new Set(['reactProps']), root: null, partials, imports: new Set(), components, composed: new Map() };
  const { root, roots } = rootElement(src);
  ctx.root = root;
  // A root v-if / v-else chain: every branch is the root (className, attrs).
  ctx.roots = roots;
  ctx.refTags = refTags(src.root);
  ctx.attrsTarget = attrsTarget(src, root);
  const body = children(ctx, src.root.children);
  const name = `${src.name}Template`;

  const slotMembers = src.slots.members
    .filter((s) => s.name !== 'default')
    .map((s) => `${s.name}?: React.ReactNode${s.paramType ? ` | ((args: ${s.paramType}) => React.ReactNode)` : ''};`);
  const refMembers = [...ctx.refs].map(([r, tag]) => `${r}Ref?: React.Ref<${tag === MIXED ? 'HTMLElement' : `HTMLElementTagNameMap['${tag}']`}>;`);
  const propNames = [...src.propNames];
  const destructure = [...propNames, 'slots = {}', ...(ctx.uses.has('contentSlots') ? ['contentSlots = {}'] : []), 'children', 'className', 'attrs', ...[...ctx.refs.keys()].map((r) => `${r}Ref`)].join(', ');

  const helpers = [];
  if (ctx.uses.has('renderSlot')) {
    helpers.push(
      'function renderSlot<A>(slot: React.ReactNode | ((args: A) => React.ReactNode), args: A): React.ReactNode {',
      "  return typeof slot === 'function' ? (slot as (args: A) => React.ReactNode)(args) : slot;",
      '}',
      '',
    );
  }
  const machine = [...ctx.uses].filter((u) => u === 'BodyPortal' || u === 'reactProps' || u === 'reactFormProps' || u === 'reactOptionProps' || u === 'reactStyle' || u === 'reactHtml').sort().join(', ');

  return [
    `// GENERATED from ${src.file.replace(/\\/g, '/')} by ${generator}. Do not edit.`,
    "import * as React from 'react';",
    ...(ctx.uses.has('createPortal') ? ["import { createPortal } from 'react-dom';"] : []),
    `import { ${machine} } from '${runtime}';`,
    ...src.imports,
    ...[...ctx.composed.values()].map((c) => `import { ${c.names.component} } from '${c.module.react}';`),
    ...[...ctx.imports].map((p) => `import { ${p.name}Template } from './${src.partialImports.get(p.name).replace(/\.vue$/, '')}.generated';`),
    '',
    `export type ${name}Props = ${src.props.text} & {`,
    `  slots?: { ${slotMembers.join(' ')} };`,
    ...(ctx.uses.has('contentSlots') ? ["  /** Each content query's children's lent slots, by query and position (<content-slot>). */", '  contentSlots?: Partial<Record<string, ReadonlyArray<Partial<Record<string, React.ReactNode>>>>>;'] : []),
    '  children?: React.ReactNode;',
    '  /** Merged onto the root element after the bag. */',
    '  className?: string;',
    '  /** The consumer\'s remaining attributes, spread onto the root element. */',
    '  attrs?: Record<string, unknown>;',
    ...refMembers.map((m) => `  ${m}`),
    '};',
    '',
    ...helpers,
    `export function ${name}({ ${destructure} }: ${name}Props): React.ReactElement {`,
    `  return (\n    <>\n${body}    </>\n  );`,
    '}',
    '',
  ].join('\n');
}

function x(ctx, expr) {
  return rewrite(expr, { locals: ctx.locals, props: ctx.src.propNames, prop: (name) => name, slots: 'slots' });
}

const pad = (depth) => '  '.repeat(depth);

function children(ctx, nodes, depth = 3) {
  return groupChains(ctx.src, nodes, renderedChildren)
    .map((item) => (item.chain ? chain(ctx, item.chain, depth) : node(ctx, item.node, depth)))
    .join('');
}

/** A child list as one JSX expression (for a conditional branch or a fallback). */
function fragment(ctx, nodesHtml, depth) {
  return `<>\n${nodesHtml}${pad(depth)}</>`;
}

function chain(ctx, branches, depth) {
  const parts = branches.map((b) => ({ cond: b.cond === null ? null : x(ctx, b.cond), jsx: fragment(ctx, element(ctx, b.el, depth + 1), depth) }));
  const expr = parts.reduceRight((rest, part) => (part.cond === null ? part.jsx : `(${part.cond}) ? ${part.jsx} : ${rest}`), 'null');
  return `${pad(depth)}{${expr}}\n`;
}

function node(ctx, n, depth) {
  if (n.type === NODE.TEXT) return `${pad(depth)}{${JSON.stringify(n.content)}}\n`;
  if (n.type === NODE.INTERPOLATION) return `${pad(depth)}{${x(ctx, n.content.content)}}\n`;
  if (n.type === NODE.ELEMENT) return element(ctx, n, depth);
  return '';
}

function element(ctx, el, depth) {
  if (el.props.some((p) => p.type === PROP.DIRECTIVE && p.name === 'for')) {
    const loop = parseFor(ctx.src, el);
    const list = x(ctx, loop.list);
    const inner = { ...ctx, locals: new Set([...ctx.locals, loop.item, ...(loop.index ? [loop.index] : [])]) };
    const key = loop.key ? x(inner, loop.key) : (loop.index ?? '__i');
    const params = `${loop.item}, ${loop.index ?? '__i'}`;
    return `${pad(depth)}{(${list}).map((${params}) => (\n${pad(depth + 1)}<React.Fragment key={${key}}>\n${bare(inner, el, depth + 2)}${pad(depth + 1)}</React.Fragment>\n${pad(depth)}))}\n`;
  }
  return bare(ctx, el, depth);
}

function bare(ctx, el, depth) {
  const to = teleportTarget(ctx.src, el);
  if (to === BODY_TARGET) {
    // A portal into a body host the runtime creates after mount: client only (#458 §4.4).
    // The host inherits data-bs-theme / dir / lang from the root, when the template names it.
    ctx.uses.add('BodyPortal');
    const from = refName(rootElement(ctx.src).root) === 'root' ? ' from={rootRef}' : '';
    return `${pad(depth)}<BodyPortal${from}>${fragment(ctx, children(ctx, el.children, depth + 1), depth)}</BodyPortal>\n`;
  }
  if (to !== null) {
    // A portal: the content renders into the core's element, nothing where the tag sits.
    ctx.uses.add('createPortal');
    const target = x(ctx, to);
    return `${pad(depth)}{(${target}) ? createPortal(${fragment(ctx, children(ctx, el.children, depth + 1), depth)}, ${target}) : null}\n`;
  }
  if (el.tagType === TAG.SLOT) return slot(ctx, el, depth);
  const lent = contentSlotUse(ctx.src, el);
  if (lent) {
    // A queried child's lent slot: the node its element carried as a prop (or its children).
    ctx.uses.add('contentSlots');
    return `${pad(depth)}{contentSlots['${lent.query}']?.[${x(ctx, lent.index)}]?.['${lent.name}'] ?? null}\n`;
  }
  const sheet = instanceStyleUse(ctx.src, el);
  if (sheet) {
    const css = x(ctx, sheet.css);
    return `${pad(depth)}{(${css}) ? <style>{${css}}</style> : null}\n`;
  }
  if (el.tagType === TAG.TEMPLATE) return children(ctx, el.children, depth);
  if (el.tagType === TAG.COMPONENT) {
    const composed = composedUse(ctx.src, el, ctx.components);
    if (composed) return composedChild(ctx, composed, depth);
    const use = partialUse(ctx.src, el, ctx.partials);
    if (!use) throw new TemplateError(ctx.src.file, el, `<${el.tag}> is neither a partial nor a registered component`);
    // A partial is a function component of its own file; it fills its slots from this template's.
    if (use.partial !== ctx.src) ctx.imports.add(use.partial);
    const binds = use.binds.map((b) => `${b.name}={${x(ctx, b.exp)}}`).join(' ');
    return `${pad(depth)}<${use.partial.name}Template ${binds} slots={slots} />\n`;
  }
  checkElement(ctx.src, el);
  const isRoot = ctx.roots.includes(el);
  // A form control's bag seeds the DOM; script owns its state afterwards. An
  // option's selection is seeded by its select's `defaultValue` (React refuses
  // `selected` on an option), so its bag goes without it.
  const spread = FORM_TAGS.has(el.tag) ? 'reactFormProps' : el.tag === 'option' ? 'reactOptionProps' : 'reactProps';

  let bagExpr = null;
  // `.prop` bindings React has no prop for (`indeterminate`), or would make a
  // controlled input of (`checked`): written onto the node by a ref callback,
  // which React re-runs every render because the arrow is new each time.
  const nodeProps = [];
  const attrs = renderedProps(el).flatMap((p) => {
    if (p.type === PROP.ATTRIBUTE) {
      const name = RENAME[p.name] ?? p.name;
      return p.value ? `${name}=${JSON.stringify(p.value.content)}` : `${name}`;
    }
    const exp = x(ctx, p.exp.content);
    if (p.name === 'bind' && !p.arg) {
      ctx.uses.add(spread);
      bagExpr = exp;
      return `{...${spread}(${exp})}`;
    }
    if (p.name === 'bind') {
      // `:value.prop` on a form control seeds it, like its bag does.
      if (p.arg.content === 'style') {
        ctx.uses.add('reactStyle');
        return `style={reactStyle(${exp})}`;
      }
      const isProp = p.modifiers.some((m) => (m.content ?? m) === 'prop');
      const seed = FORM_TAGS.has(el.tag) && p.arg.content === 'value' && isProp;
      if (isProp && !seed) {
        nodeProps.push({ name: p.arg.content, exp });
        return [];
      }
      // A seeded value also follows later changes (an outside write after the user moved it),
      // except on a select (see the README) and on an element that carries a ref.
      if (seed && el.tag !== 'select' && !refName(el)) nodeProps.push({ name: 'value', exp, sync: true });
      const name = seed ? 'defaultValue' : (RENAME[p.arg.content] ?? p.arg.content);
      return `${name}={${exp}}`;
    }
    return `${eventProp(p.arg.content)}={${exp}}`;
  });
  const ref = refName(el);
  if (ref && nodeProps.some((p) => !p.sync)) throw new TemplateError(ctx.src.file, el, 'an element with a ref takes no .prop binding other than :value.prop');
  if (ref) {
    // One ref on branches of different tags (a root chain) is typed HTMLElement.
    const tag = ctx.refTags.get(ref).size > 1 ? MIXED : el.tag;
    ctx.refs.set(ref, tag);
    attrs.push(tag === MIXED ? `ref={${ref}Ref as React.Ref<HTMLElementTagNameMap['${el.tag}']>}` : `ref={${ref}Ref}`);
  }
  if (nodeProps.length) {
    // The values are read during render, where the template's v-if narrowing still holds; the
    // ref only writes them. A live value is written only when it differs, so a caret survives.
    const node = el.tag === 'input' ? 'HTMLInputElement' : el.tag === 'textarea' ? 'HTMLTextAreaElement' : 'HTMLElement & Record<string, unknown>';
    const writes = nodeProps.map((p, i) => (p.sync ? `if (node.value !== String(p${i})) node.value = String(p${i});` : `node.${p.name} = p${i};`));
    attrs.push(`ref={((${nodeProps.map((_, i) => `p${i}`).join(', ')}) => (node: ${node} | null) => { if (node) { ${writes.join(' ')} } })(${nodeProps.map((p) => p.exp).join(', ')})}`);
  }
  // v-html: core-produced markup, never consumer input. One object per string (#481 D10): React 19
  // rewrites innerHTML whenever the object differs, which rebuilt the nodes on every render.
  const html = directive(el, 'html');
  if (html) {
    ctx.uses.add('reactHtml');
    attrs.push(`dangerouslySetInnerHTML={reactHtml(${x(ctx, html.exp.content)})}`);
  }
  if (el === ctx.attrsTarget || (ctx.attrsTarget === ctx.root && isRoot)) {
    attrs.push('{...attrs}');
    // A role in the core's bag is its ARIA contract: a consumer role never replaces it.
    if (bagExpr) attrs.push(`role={(${bagExpr}['role'] as string | null | undefined) ?? (attrs?.['role'] as string | undefined)}`);
  }
  if (isRoot) {
    const base = bagExpr ? `${bagExpr}['class']` : JSON.stringify(el.props.find((p) => p.type === PROP.ATTRIBUTE && p.name === 'class')?.value?.content ?? '');
    attrs.push(`className={[${base}, className].filter(Boolean).join(' ') || undefined}`);
  }
  // React's JSX types do not list every native element yet (`selectedcontent`).
  if (NATIVE_TAGS.has(el.tag)) {
    if (attrs.length || meaningful(el.children).length) throw new TemplateError(ctx.src.file, el, `<${el.tag}> takes no attributes or content`);
    return `${pad(depth)}{React.createElement('${el.tag}')}\n`;
  }
  const open = `<${el.tag}${attrs.length ? ' ' + attrs.join(' ') : ''}`;
  if (VOID_TAGS.has(el.tag)) return `${pad(depth)}${open} />\n`;
  const inner = children(ctx, el.children, depth + 1);
  return inner ? `${pad(depth)}${open}>\n${inner}${pad(depth)}</${el.tag}>\n` : `${pad(depth)}${open} />\n`;
}

/**
 * A composed child is its React component: inputs as props, outputs as `on<Name>`
 * callbacks (called with the payload), a named slot as a prop (a render function when
 * scoped), default content as children.
 */
function composedChild(ctx, { child, inputs, outputs, models, attrs, binds, bag, slots, content }, depth) {
  ctx.composed.set(child.tag, child);
  const Name = child.names.component;
  const fragmentOf = (inner, nodes) => `<>\n${children(inner, nodes, depth + 2)}${pad(depth + 1)}</>`;
  const parts = [
    ...(bag ? (ctx.uses.add('reactProps'), [`{...reactProps(${x(ctx, bag)})}`]) : []),
    ...attrs.map((a) => `${RENAME[a.name] ?? a.name}=${JSON.stringify(a.value)}`),
    ...binds.map((b) => `${RENAME[b.name] ?? b.name}={${x(ctx, b.exp)}}`),
    ...inputs.map((i) => `${i.name}={${x(ctx, i.exp)}}`),
    ...models.flatMap((m) => [`${m.name}={${x(ctx, m.exp)}.value}`, `${m.output.react}={${x(ctx, m.exp)}.set}`]),
    ...outputs.map((o) => `${o.output.react}={${x(ctx, o.exp)}}`),
    ...slots.map((slot) => {
      const inner = { ...ctx, locals: new Set([...ctx.locals, ...slot.params]) };
      return slot.scoped
        ? `${slot.name}={({ ${slot.params.join(', ')} }) => (${fragmentOf(inner, slot.children)})}`
        : `${slot.name}={${fragmentOf(ctx, slot.children)}}`;
    }),
  ];
  const open = `<${Name}${parts.length ? ' ' + parts.join(' ') : ''}`;
  const inner = children(ctx, content, depth + 1);
  return inner ? `${pad(depth)}${open}>\n${inner}${pad(depth)}</${Name}>\n` : `${pad(depth)}${open} />\n`;
}

function slot(ctx, el, depth) {
  const name = slotName(el);
  const args = slotArgs(el).filter((a) => a.name !== 'name');
  const fallbackHtml = children(ctx, el.children, depth + 1);
  const fallback = fallbackHtml ? fragment(ctx, fallbackHtml, depth) : 'null';
  if (name === 'default') return `${pad(depth)}{children ?? ${fallback}}\n`;
  const ref = `slots.${name}`;
  const value = args.length
    ? (ctx.uses.add('renderSlot'), `renderSlot(${ref}, { ${args.map((a) => `${a.name}: ${x(ctx, a.exp)}`).join(', ')} })`)
    : ref;
  return `${pad(depth)}{${ref} !== undefined ? ${value} : ${fallback}}\n`;
}
