// Spike S3 (#481): which groups use a class a Bootstrap part styles without listing that part.
// Throwaway audit, the shape PRD D3's conformance spec would take:
// - the classes: template `class="…"` and the literals of `:class`, and in the group's TypeScript only the
//   string literals inside a `class:` property's value (parsed with the TypeScript compiler, so a
//   `role: 'row'` or `scope: 'col'` on the same line is not a class);
// - a collision: a class that a part's PART_CLASSES `root` or `sub` matches (Bootstrap styles it), whose part
//   is not in the group's manifest `bootstrap` list.
// Run from the repo root: node docs/prd/spikes/issue-481/s3-owned-classes.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { PART_CLASSES } from '../../../../tools/scripts/lib/scope-bootstrap.mjs';

const ROOT = 'libs/mintplayer-ui-core';
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return ['generated', 'node_modules'].includes(name) ? [] : walk(path);
    return [path];
  });

const partOf = (cls) => Object.entries(PART_CLASSES).find(([, c]) => c.root.test(cls) || c.sub?.test(cls))?.[0];
const tokens = (s) => s.split(/\s+/).filter((t) => /^[a-z][a-z0-9-]*$/.test(t));

/** The string pieces inside every `class:` property value of a TypeScript file. */
function tsClassStrings(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found = [];
  const collect = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) found.push([node.text, node]);
    else if (ts.isTemplateExpression(node)) {
      found.push([node.head.text, node]);
      node.templateSpans.forEach((span) => found.push([span.literal.text, span]));
    }
    ts.forEachChild(node, collect);
  };
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && (node.name.getText(source) === 'class' || node.name.getText(source) === "'class'")) collect(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.map(([s, node]) => [s, source.getLineAndCharacterOfPosition(node.getStart()).line + 1]);
}

function vueClassStrings(text) {
  const found = [];
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/\sclass="([^"]*)"/g)) found.push([m[1], i + 1]);
    for (const m of line.matchAll(/:class="([^"]*)"/g)) for (const l of m[1].matchAll(/'([^']*)'/g)) found.push([l[1], i + 1]);
  });
  return found;
}

const manifests = walk(ROOT).filter((p) => /[\\/]src[\\/][^\\/]+\.component\.ts$/.test(p));
const report = [];
for (const manifest of manifests) {
  const group = (await import(pathToFileURL(join(process.cwd(), manifest)).href)).default;
  if (!group?.group) continue;
  const listed = group.style?.bootstrap ?? [];
  const files = walk(dirname(manifest)).filter((p) => /\.(ts|vue)$/.test(p) && !/\.(spec|styles)\.ts$|\.component\.ts$/.test(p));
  const collisions = new Map();
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const strings = file.endsWith('.vue') ? vueClassStrings(text) : tsClassStrings(file, text);
    for (const [s, line] of strings)
      for (const cls of tokens(s)) {
        const part = partOf(cls);
        if (part && !listed.includes(part) && !collisions.has(cls)) collisions.set(cls, `${part} · ${relative(process.cwd(), file).replace(/\\/g, '/')}:${line}`);
      }
  }
  if (collisions.size) report.push({ group: group.group, listed, collisions: [...collisions].map(([c, at]) => `${c} (${at})`) });
}
console.log(JSON.stringify({ manifests: manifests.length, report }, null, 1));
