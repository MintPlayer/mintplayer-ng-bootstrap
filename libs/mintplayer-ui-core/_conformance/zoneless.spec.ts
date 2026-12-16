import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * #498 D5 (owner, 2026-12-15): every library works in a zoneless Angular app, and
 * none needs zone.js. A zoneless app renders when a signal it reads changes, in a
 * task Angular schedules, so nothing may wait for "the zone to settle": no
 * `NgZone`, no `onStable` / `onMicrotaskEmpty`, no `runOutsideAngular`, no
 * zone-based change detection, and no zone.js in any package. Code that must run
 * after Angular has rendered uses `afterNextRender`; a core that reads the DOM a
 * front renders checks that the DOM shows its state (the dock's split signature)
 * instead of assuming a frame comes after the render.
 */
const WORKSPACE = existsSync(join(process.cwd(), 'libs')) ? process.cwd() : join(process.cwd(), '..', '..');

/** An import or polyfill entry of zone.js, or a zone API. One pattern: the scan reads every source once. */
const ZONE_USE = /['"]zone\.js(?:\/[^'"]*)?['"]|\b(?:NgZone|onStable|onMicrotaskEmpty|runOutsideAngular|provideZoneChangeDetection)\b/;

/**
 * Hand-written sources, test setups and the manifests that could list zone.js. Not the compiler's output
 * (`generated/`, `*.generated.ts`): the compiler's own source is scanned, and what it emits comes from there.
 */
const isSource = (name: string): boolean =>
  (/\.(ts|tsx|mts|vue)$/.test(name) && !/\.d\.ts$|\.generated\.ts$/.test(name)) || name === 'package.json' || name === 'project.json';

const SKIPPED = new Set(['node_modules', 'dist', 'coverage', 'generated', '_conformance']);

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !SKIPPED.has(entry.name) && !entry.name.startsWith('.'))
    .flatMap((entry) => {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return walk(full);
      return isSource(entry.name) ? [full] : [];
    });

describe('every library is zoneless (#498 D5)', () => {
  // Reads every library's sources: a few seconds on Windows, more beside the rest of the suite.
  it('uses no zone API and needs no zone.js, specs and test setups included', () => {
    const libs = join(WORKSPACE, 'libs');
    const found = walk(libs)
      .filter((file) => ZONE_USE.test(readFileSync(file, 'utf8')))
      .map((file) => file.slice(libs.length + 1).replace(/\\/g, '/'));
    expect(found).toEqual([]);
  }, 60_000);

  it('keeps zone.js out of the workspace', () => {
    const manifest = JSON.parse(readFileSync(join(WORKSPACE, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
    const declared = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].flatMap((field) => Object.keys(manifest[field] ?? {}));
    expect(declared).not.toContain('zone.js');
  });
});
