// Lit: a template function the hand-written light-DOM element calls from
// render(). Named slots arrive as `slots.<name>` (nodes the element captured,
// or a callback for a scoped slot), the default slot as `slots.default`. A
// `mp-host` root is the element itself: only its children are emitted, and the
// element applies the root bag to itself with hostProps().
import { rewrite } from './expressions.mjs';
import { BODY_TARGET, GENERATOR, attrsTarget, NODE, PROP, TAG, TemplateError, VOID_TAGS, checkElement, composedUse, directive, groupChains, meaningful, parseFor, refName, renderedProps, rootElement, isSelectSeed, contentSlotUse, instanceStyleUse, partialUse, slotArgs, slotName, teleportTarget } from './source.mjs';

const escapeText = (text) => text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/</g, '&lt;');
const escapeAttr = (text) => escapeText(text).replace(/"/g, '&quot;');

/** `select.view.vue`'s `option` slot → `SelectOptionSlotArgs`. */
export function slotArgsType(src, slot) {
  return `${src.name}${slot[0].toUpperCase()}${slot.slice(1).replace(/-(\w)/g, (_, c) => c.toUpperCase())}SlotArgs`;
}

/** `navbar-dropdown.view.vue` → `navbarDropdownTemplate`. */
const templateFunction = (src) => `${src.name[0].toLowerCase()}${src.name.slice(1)}Template`;

export function emitLit(src, { generator = GENERATOR, runtime, partials, components } = {}) {
  if (!runtime) throw new Error('emitLit: options.runtime must name the module that exports the props() directive');
  const ctx = { src, locals: new Set(), refs: new Map(), uses: new Set([src.svg ? 'svg' : 'html']), partials, imports: new Set(), components, composed: new Map(), svg: !!src.svg };
  const { root, host } = rootElement(src);
  // The inner mp-attrs node of a host-rooted template takes the host's forwarded attributes (takeHostAttrs).
  const target = host ? attrsTarget(src, root) : null;
  ctx.forwardTarget = host && target !== root ? target : null;
  const body = host ? children(ctx, root.children, 2) : children(ctx, src.root.children, 2);
  const name = templateFunction(src);
  const type = `${src.name}TemplateProps`;

  const slotMembers = src.slots.members.map(
    (s) => `${s.name}?: unknown${s.paramType ? ` | ((args: ${s.paramType}) => unknown)` : ''};`,
  );
  const lit = ['html', 'svg', 'nothing', 'type TemplateResult'].filter((u) => u === 'type TemplateResult' || ctx.uses.has(u));
  const directives = [];
  if (ctx.uses.has('repeat')) directives.push("import { repeat } from 'lit/directives/repeat.js';");
  if (ctx.uses.has('ref')) directives.push("import { ref, type Ref } from 'lit/directives/ref.js';");
  if (ctx.uses.has('unsafeHTML')) directives.push("import { unsafeHTML } from 'lit/directives/unsafe-html.js';");
  if (ctx.uses.has('styleMap')) directives.push("import { styleMap } from 'lit/directives/style-map.js';");
  const runtimeDirectives = ['bodyTeleport', 'forwardHostAttrs', 'instanceStyle', 'props', 'teleport', 'type HostAttrs'].filter((u) => ctx.uses.has(u) || (u === 'type HostAttrs' && ctx.uses.has('forwardHostAttrs')));
  if (runtimeDirectives.length) directives.push(`import { ${runtimeDirectives.join(', ')} } from '${runtime}';`);
  const helpers = ctx.uses.has('renderSlot')
    ? ["function renderSlot<A>(slot: unknown, args: A): unknown {", "  return typeof slot === 'function' ? (slot as (args: A) => unknown)(args) : slot;", '}', '']
    : [];
  const destructure = [...src.propNames, 'slots = {}', ...(ctx.uses.has('contentSlots') ? ['contentSlots = {}'] : []), ...(ctx.forwardTarget ? ['hostAttrs'] : []), ...[...ctx.refs.keys()].map((r) => `${r}Ref`)].join(', ');

  return [
    `// GENERATED from ${src.file.replace(/\\/g, '/')} by ${generator}. Do not edit.`,
    `import { ${lit.join(', ')} } from 'lit';`,
    ...directives,
    ...src.imports,
    // A composed element registers itself on import; its class types the render callbacks.
    // Once per entry: two elements of one entry (the breadcrumb and its item, #481 D2) share it.
    ...[...new Set([...ctx.composed.values()].map((c) => c.module.lit))].map((module) => `import '${module}';`),
    ...[...ctx.composed.values()].map((c) => `import type { ${c.names.lit} } from '${c.module.lit}';`),
    ...[...ctx.imports].map((p) => `import { ${templateFunction(p)} } from './${src.partialImports.get(p.name).replace(/\.vue$/, '')}.generated';`),
    '',
    // A scoped slot's arguments, for the element's `<slot>Renderer` property.
    ...src.slots.members.filter((s) => s.paramType).map((s) => `export type ${slotArgsType(src, s.name)} = ${s.paramType};`),
    `export type ${type} = ${src.props.text} & {`,
    `  slots?: { ${slotMembers.join(' ')} };`,
    ...(ctx.uses.has('contentSlots') ? ["  /** Each content query's children's lent slots, by query and position (<content-slot>). */", '  contentSlots?: Partial<Record<string, ReadonlyArray<Partial<Record<string, unknown>>>>>;'] : []),
    ...(ctx.forwardTarget ? ["  /** The element's forwarded aria-* / id / tabindex (takeHostAttrs), for its mp-attrs node. */", '  hostAttrs?: HostAttrs | null;'] : []),
    ...[...ctx.refs].map(([r, tag]) => `  ${r}Ref?: Ref<HTMLElementTagNameMap['${tag}']>;`),
    '};',
    '',
    ...helpers,
    `export function ${name}({ ${destructure} }: ${type}): TemplateResult {`,
    `  return ${src.svg ? 'svg' : 'html'}\`\n${body}  \`;`,
    '}',
    '',
  ].join('\n');
}

function x(ctx, expr) {
  return rewrite(expr, { locals: ctx.locals, props: ctx.src.propNames, prop: (name) => name, slots: 'slots' });
}

const pad = (depth) => '  '.repeat(depth);

function children(ctx, nodes, depth) {
  return groupChains(ctx.src, nodes)
    .map((item) => (item.chain ? chain(ctx, item.chain, depth) : node(ctx, item.node, depth)))
    .join('');
}

// A sub-template inside an <svg> is tagged svg, not html: html would parse its
// elements in the HTML namespace, as unknown elements that never draw.
function sub(ctx, inner, depth) {
  const tag = ctx.svg ? 'svg' : 'html';
  ctx.uses.add(tag);
  return `${tag}\`\n${inner}${pad(depth)}\``;
}

function chain(ctx, branches, depth) {
  ctx.uses.add('nothing');
  const parts = branches.map((b) => ({ cond: b.cond === null ? null : x(ctx, b.cond), tpl: sub(ctx, element(ctx, b.el, depth + 1), depth) }));
  const expr = parts.reduceRight((rest, part) => (part.cond === null ? part.tpl : `(${part.cond}) ? ${part.tpl} : ${rest}`), 'nothing');
  return `${pad(depth)}\${${expr}}\n`;
}

function node(ctx, n, depth) {
  if (n.type === NODE.TEXT) return `${pad(depth)}${escapeText(n.content)}\n`;
  if (n.type === NODE.INTERPOLATION) return `${pad(depth)}\${${x(ctx, n.content.content)}}\n`;
  if (n.type === NODE.ELEMENT) return element(ctx, n, depth);
  return '';
}

function element(ctx, el, depth) {
  if (el.props.some((p) => p.type === PROP.DIRECTIVE && p.name === 'for')) {
    const loop = parseFor(ctx.src, el);
    const list = x(ctx, loop.list);
    const inner = { ...ctx, locals: new Set([...ctx.locals, loop.item, ...(loop.index ? [loop.index] : [])]) };
    const params = `${loop.item}${loop.index ? `, ${loop.index}` : ''}`;
    const tpl = sub(inner, bare(inner, el, depth + 1), depth);
    if (!loop.key) return `${pad(depth)}\${(${list}).map((${params}) => ${tpl})}\n`;
    ctx.uses.add('repeat');
    return `${pad(depth)}\${repeat(${list}, (${params}) => ${x(inner, loop.key)}, (${params}) => ${tpl})}\n`;
  }
  return bare(ctx, el, depth);
}

function bare(ctx, el, depth) {
  const to = teleportTarget(ctx.src, el);
  if (to === BODY_TARGET) {
    // The overlay form (#458 §4.4): rendered into a body host while connected.
    ctx.uses.add('bodyTeleport');
    return `${pad(depth)}\${bodyTeleport(${sub(ctx, children(ctx, el.children, depth + 1), depth)})}\n`;
  }
  if (to !== null) {
    // The directive renders the content into the core's element, nothing where it sits.
    ctx.uses.add('teleport');
    return `${pad(depth)}\${teleport(${x(ctx, to)}, ${sub(ctx, children(ctx, el.children, depth + 1), depth)})}\n`;
  }
  if (el.tagType === TAG.SLOT) return slot(ctx, el, depth);
  const lent = contentSlotUse(ctx.src, el);
  if (lent) {
    // A queried child's lent slot: the `slot=` children its element captured, moved here.
    ctx.uses.add('contentSlots');
    ctx.uses.add('nothing');
    return `${pad(depth)}\${contentSlots['${lent.query}']?.[${x(ctx, lent.index)}]?.['${lent.name}'] ?? nothing}\n`;
  }
  const sheet = instanceStyleUse(ctx.src, el);
  if (sheet) {
    // A binding inside a lit <style> is not supported: the directive renders the element.
    ctx.uses.add('instanceStyle');
    return `${pad(depth)}\${instanceStyle(${x(ctx, sheet.css)})}\n`;
  }
  if (el.tagType === TAG.TEMPLATE) return children(ctx, el.children, depth);
  if (el.tagType === TAG.COMPONENT) {
    const composed = composedUse(ctx.src, el, ctx.components);
    if (composed) return composedChild(ctx, composed, depth);
    const use = partialUse(ctx.src, el, ctx.partials);
    if (!use) throw new TemplateError(ctx.src.file, el, `<${el.tag}> is neither a partial nor a registered component`);
    // A partial is a template function of its own file; it fills its slots from this template's.
    if (use.partial !== ctx.src) ctx.imports.add(use.partial);
    const args = [...use.binds.map((b) => `${b.name}: ${x(ctx, b.exp)}`), 'slots'].join(', ');
    return `${pad(depth)}\${${templateFunction(use.partial)}({ ${args} })}\n`;
  }
  checkElement(ctx.src, el);

  const attrs = renderedProps(el).filter((p) => !isSelectSeed(el, p)).map((p) => {
    if (p.type === PROP.ATTRIBUTE) return p.value ? `${p.name}="${escapeAttr(p.value.content)}"` : p.name;
    const exp = x(ctx, p.exp.content);
    if (p.name === 'bind' && !p.arg) {
      ctx.uses.add('props');
      if (el !== ctx.forwardTarget) return `\${props(${exp})}`;
      ctx.uses.add('forwardHostAttrs');
      return `\${props(forwardHostAttrs(${exp}, hostAttrs))}`;
    }
    if (p.name === 'bind') {
      if (p.modifiers.some((m) => (m.content ?? m) === 'prop')) return `.${p.arg.content}=\${${exp}}`;
      if (p.arg.content === 'style') {
        ctx.uses.add('styleMap');
        return `style=\${styleMap(${exp})}`;
      }
      ctx.uses.add('nothing');
      return `${p.arg.content}=\${(${exp}) ?? nothing}`;
    }
    return `@${p.arg.content}=\${${exp}}`;
  });
  if (el === ctx.forwardTarget && !ctx.uses.has('forwardHostAttrs')) {
    // An mp-attrs node without a bag of its own still takes the host's attributes.
    ctx.uses.add('props');
    ctx.uses.add('forwardHostAttrs');
    attrs.push('${props(forwardHostAttrs(null, hostAttrs))}');
  }
  const ref = refName(el);
  if (ref) {
    ctx.refs.set(ref, el.tag);
    ctx.uses.add('ref');
    attrs.push(`\${ref(${ref}Ref)}`);
  }
  const open = `<${el.tag}${attrs.length ? ' ' + attrs.join(' ') : ''}>`;
  if (VOID_TAGS.has(el.tag)) return `${pad(depth)}${open}\n`;
  // v-html: core-produced markup, never consumer input.
  const html = directive(el, 'html');
  if (html) {
    ctx.uses.add('unsafeHTML');
    return `${pad(depth)}${open}\${unsafeHTML(${x(ctx, html.exp.content)})}</${el.tag}>\n`;
  }
  // Text-only content stays on the element's line: indenting it would put the
  // indentation into textContent, which the other fronts condense away.
  const content = el.children.filter((c) => c.type !== NODE.COMMENT);
  if (content.length && content.every((c) => c.type === NODE.TEXT || c.type === NODE.INTERPOLATION)) {
    const text = content
      .map((c) => (c.type === NODE.TEXT ? escapeText(c.content.replace(/\s+/g, ' ')) : `\${${x(ctx, c.content.content)}}`))
      .join('')
      .trim();
    return `${pad(depth)}${open}${text}</${el.tag}>\n`;
  }
  const within = el.tag === 'svg' ? { ...ctx, svg: true } : el.tag === 'foreignObject' ? { ...ctx, svg: false } : ctx;
  const inner = children(within, el.children, depth + 1);
  return inner ? `${pad(depth)}${open}\n${inner}${pad(depth)}</${el.tag}>\n` : `${pad(depth)}${open}</${el.tag}>\n`;
}

/** A slot's render-callback property on a compiled Lit element: `editor` → `editorRenderer`. */
export const rendererProperty = (slot) => `${slot.replace(/-(\w)/g, (_, c) => c.toUpperCase())}Renderer`;

/**
 * A composed child is its element: inputs and models as properties, outputs as the
 * lowercased events (the handler gets the detail), and all content as render callbacks,
 * never as children: the element takes its light children out of itself, which would
 * strand this template's parts. `data-mp-owned` keeps an enclosing host from adopting it.
 */
function composedChild(ctx, { child, inputs, outputs, models, attrs, binds, bag, slots, content }, depth) {
  ctx.composed.set(child.tag, child);
  ctx.uses.add('nothing');
  const parts = [
    'data-mp-owned',
    ...attrs.map((a) => `${a.name}="${escapeAttr(a.value)}"`),
    ...binds.map((b) => `${b.name}=\${(${x(ctx, b.exp)}) ?? nothing}`),
    ...(bag ? (ctx.uses.add('props'), [`\${props(${x(ctx, bag)})}`]) : []),
    ...inputs.map((i) => `.${i.name}=\${${x(ctx, i.exp)}}`),
    // The element's events bubble, so a listener here also hears the same output from any
    // element of that kind nested inside this one (a tree's subtrees): only its own count.
    ...models.flatMap((m) => [`.${m.name}=\${${x(ctx, m.exp)}.value}`, `@${m.output.lower}=\${(e: CustomEvent) => e.target === e.currentTarget && ${x(ctx, m.exp)}.set(e.detail)}`]),
    ...outputs.map((o) => `@${o.output.lower}=\${(e: CustomEvent) => e.target === e.currentTarget && ${x(ctx, o.exp)}(e.detail)}`),
    ...slots.map((slot) => {
      const inner = { ...ctx, locals: new Set([...ctx.locals, ...slot.params]) };
      const prop = rendererProperty(slot.name);
      const args = slot.scoped ? `({ ${slot.params.join(', ')} }: Parameters<NonNullable<${child.names.lit}['${prop}']>>[0])` : '()';
      return `.${prop}=\${${args} => ${sub(inner, children(inner, slot.children, depth + 2), depth + 1)}}`;
    }),
    ...(meaningful(content).length ? [`.defaultRenderer=\${() => ${sub(ctx, children(ctx, content, depth + 2), depth + 1)}}`] : []),
  ];
  return `${pad(depth)}<${child.tag} ${parts.join(' ')}></${child.tag}>\n`;
}

function slot(ctx, el, depth) {
  const name = slotName(el);
  const args = slotArgs(el).filter((a) => a.name !== 'name');
  const fallbackHtml = children(ctx, el.children, depth + 1);
  ctx.uses.add('nothing');
  const fallback = fallbackHtml ? sub(ctx, fallbackHtml, depth) : 'nothing';
  const ref = `slots.${name}`;
  const value = args.length
    ? (ctx.uses.add('renderSlot'), `renderSlot(${ref}, { ${args.map((a) => `${a.name}: ${x(ctx, a.exp)}`).join(', ')} })`)
    : ref;
  return `${pad(depth)}\${${ref} !== undefined ? ${value} : ${fallback}}\n`;
}
