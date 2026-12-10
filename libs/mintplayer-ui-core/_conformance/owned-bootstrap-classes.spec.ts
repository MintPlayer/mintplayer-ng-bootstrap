/**
 * #481 D3: a class that a Bootstrap part styles belongs to that partial. A
 * group whose templates or bags use such a class must list the partial in its
 * own manifest (`style.bootstrap`), or another component that installs the part
 * restyles it on the same page. That happened three times: the file manager's
 * `breadcrumb-item` spans got Bootstrap's "/" divider beside its own "›" (#481
 * item 2), the code snippet's `.toast` notice was hidden by the toast part, and
 * the hierarchy chart's path borrowed `.breadcrumb`.
 *
 * - The classes: template `class="…"` and the string literals of `:class`, and
 *   in TypeScript only the strings inside a `class:` property's value (parsed
 *   with the TypeScript compiler, so a `role: 'row'` beside it is not one).
 * - Owned: a class that a part's `PART_CLASSES` root or sub pattern matches,
 *   i.e. one Bootstrap styles. `OWNED_CLASSES` is broader (whole prefixes, for
 *   scoping) and is not used here.
 * - Exemptions name the group and the class, with the reason.
 *
 * Shaped like spike S3 (docs/prd/spikes/issue-481/s3-owned-classes.mjs).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { PART_CLASSES } from '../../../tools/scripts/lib/scope-bootstrap.mjs';

interface Manifest {
  readonly group?: string;
  readonly style?: { readonly bootstrap?: readonly string[] };
}

const UI_CORE = resolve(__dirname, '..');
// Groups sit at `<name>/src` or, for the charts, `charts/<name>/src`.
const manifests = import.meta.glob<{ default: Manifest }>(['../*/src/*.component.ts', '../*/*/src/*.component.ts'], { eager: true });

/** A class a group renders without listing its partial, on purpose. */
const EXEMPT: Record<string, Record<string, string>> = {
  dropdown: { 'nav-link': 'the disclosure renders it only inside a navbar, which lists nav' },
};

const roles = PART_CLASSES as Record<string, { root: RegExp; sub?: RegExp }>;
const partOf = (cls: string) => Object.entries(roles).find(([, c]) => c.root.test(cls) || c.sub?.test(cls))?.[0];
const tokens = (s: string) => s.split(/\s+/).filter((t) => /^[a-z][a-z0-9-]*$/.test(t));

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return ['generated', 'node_modules'].includes(name) ? [] : walk(path);
    return [path];
  });

/** The string pieces inside every `class:` property value of a TypeScript file, with their lines. */
function tsClassStrings(file: string, text: string): [string, number][] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found: [string, ts.Node][] = [];
  const collect = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) found.push([node.text, node]);
    else if (ts.isTemplateExpression(node)) {
      found.push([node.head.text, node]);
      node.templateSpans.forEach((span) => found.push([span.literal.text, span]));
    }
    ts.forEachChild(node, collect);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node) && ['class', "'class'"].includes(node.name.getText(source))) collect(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.map(([s, node]) => [s, source.getLineAndCharacterOfPosition(node.getStart()).line + 1]);
}

function vueClassStrings(text: string): [string, number][] {
  return text.split('\n').flatMap((line, i) => [
    ...[...line.matchAll(/\sclass="([^"]*)"/g)].map((m): [string, number] => [m[1], i + 1]),
    ...[...line.matchAll(/:class="([^"]*)"/g)].flatMap((m) => [...m[1].matchAll(/'([^']*)'/g)].map((l): [string, number] => [l[1], i + 1])),
  ]);
}

/** Every owned class a group uses without listing its partial: `class (partial · file:line)`. */
function collisions(manifestPath: string, manifest: Manifest): string[] {
  const listed = manifest.style?.bootstrap ?? [];
  const exempt = EXEMPT[manifest.group ?? ''] ?? {};
  const files = walk(dirname(manifestPath)).filter((p) => /\.(ts|vue)$/.test(p) && !/\.(spec|styles)\.ts$|\.component\.ts$/.test(p));
  const found = new Map<string, string>();
  files.forEach((file) => {
    const text = readFileSync(file, 'utf8');
    const strings = file.endsWith('.vue') ? vueClassStrings(text) : tsClassStrings(file, text);
    strings.forEach(([s, line]) =>
      tokens(s).forEach((cls) => {
        const part = partOf(cls);
        if (part && !listed.includes(part) && !(cls in exempt) && !found.has(cls)) {
          found.set(cls, `${cls} (${part} · ${relative(UI_CORE, file).replace(/\\/g, '/')}:${line})`);
        }
      }),
    );
  });
  return [...found.values()];
}

const groups = Object.entries(manifests)
  .map(([path, mod]) => ({ path: resolve(__dirname, path), manifest: mod.default }))
  .filter((g) => !!g.manifest?.group);

describe("a partial's classes belong to that partial (#481 D3)", () => {
  it('finds the groups', () => {
    expect(groups.length).toBeGreaterThan(40);
  });

  it.each(groups.map((g) => [g.manifest.group!, g] as const))('%s lists the partial of every Bootstrap class it renders', (_, g) => {
    expect(collisions(g.path, g.manifest)).toEqual([]);
  });

  it('keeps each exemption needed: the group still renders the class', () => {
    Object.entries(EXEMPT).forEach(([group, classes]) => {
      const g = groups.find((x) => x.manifest.group === group);
      expect(g, group).toBeDefined();
      const files = walk(dirname(g!.path)).filter((p) => /\.(ts|vue)$/.test(p) && !/\.spec\.ts$/.test(p));
      Object.keys(classes).forEach((cls) => expect(files.some((f) => readFileSync(f, 'utf8').includes(cls)), `${group}: ${cls}`).toBe(true));
    });
  });
});
