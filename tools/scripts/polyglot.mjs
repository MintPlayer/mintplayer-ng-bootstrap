#!/usr/bin/env node
/**
 * Writes the TypeScript of a project's Polyglot sources (`pg/**`), as its pgconfig.json routes it (#187 D19, D21).
 *
 *   node tools/scripts/polyglot.mjs libs/mintplayer-ui-core
 *
 * The CLI is a native binary from Polyglot's own release, pinned by version and by the hash of each archive, and kept in
 * node_modules/.cache. The build here needs no .NET. To be replaced by Polyglot's npm package once that is released
 * (P47): then delete this file and let the target call `polyglot build`.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const VERSION = '0.12.0';
/** `<process.platform>-<process.arch>` → the archive in the release and its sha256. */
const ARCHIVES = {
  'win32-x64': ['polyglot-win-x64.zip', '73e6ec1ec04706908fe24b77ff6adb819adcdb468424c1ab0677336ee0b5bde9'],
  'linux-x64': ['polyglot-linux-x64.tar.gz', 'da7edb43b6098f413cfce1449236fdb811532903203270c72e3417c3056f423b'],
  'linux-arm64': ['polyglot-linux-arm64.tar.gz', '30908ed02c9c710eaafd1bfdea6124edd5f41c74ea7255ed5a17d651cc417de7'],
  'darwin-x64': ['polyglot-osx-x64.tar.gz', 'fadf4f0113fde346cb6c863ba7839b441ec0949a54854bd3a00a4fe90aa1bb2a'],
  'darwin-arm64': ['polyglot-osx-arm64.tar.gz', 'f3dde5b83de926e73ad244abf0025c63f9cfd4ae185c84e689772ebbbf5f7043'],
};
const EXE = process.platform === 'win32' ? 'polyglot.exe' : 'polyglot';

/** The archive may or may not have a folder of its own. */
const findCli = (dir) => {
  const found = readdirSync(dir, { recursive: true, withFileTypes: true }).find((e) => e.isFile() && e.name === EXE);
  return found && join(found.parentPath, found.name);
};

async function cli() {
  const cache = resolve(import.meta.dirname, '../../node_modules/.cache/polyglot');
  const home = join(cache, VERSION);
  if (existsSync(home)) return findCli(home);

  const archive = ARCHIVES[`${process.platform}-${process.arch}`];
  if (!archive) throw new Error(`Polyglot ${VERSION} has no CLI for ${process.platform}-${process.arch}.`);
  const [name, sha256] = archive;
  const url = `https://github.com/MintPlayer/MintPlayer.Polyglot/releases/download/v${VERSION}/${name}`;
  console.log(`polyglot: downloading ${url}`);
  // Every CI job downloads it: one hiccup must not fail a build.
  const get = (left) => fetch(url).then((r) => (r.status >= 500 && left ? get(left - 1) : r), (error) => { if (left) return get(left - 1); throw error; });
  const response = await get(2);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== sha256) throw new Error(`${name}: sha256 is ${actual}, expected ${sha256}`);

  // Unpacked beside its final place and moved in one step, so an interrupted run leaves no half CLI.
  mkdirSync(cache, { recursive: true });
  const temporary = mkdtempSync(join(cache, 'download-'));
  try {
    writeFileSync(join(temporary, name), bytes);
    mkdirSync(join(temporary, 'cli'));
    // Windows' own tar reads zip; the tar of Git Bash, which may come first on the PATH, doesn't.
    const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
    execFileSync(tar, ['-xf', name, '-C', 'cli'], { cwd: temporary, stdio: 'inherit' });
    const unpacked = findCli(join(temporary, 'cli'));
    if (!unpacked) throw new Error(`${name} holds no ${EXE}`);
    if (process.platform !== 'win32') chmodSync(unpacked, 0o755);
    try {
      renameSync(join(temporary, 'cli'), home);
    } catch (error) {
      // Another process was first.
      if (!existsSync(home)) throw error;
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
  return findCli(home);
}

const project = resolve(process.argv[2] ?? '.');
if (!existsSync(join(project, 'pgconfig.json'))) throw new Error(`No pgconfig.json in ${project}.`);
// The compiler reports its own errors: pass its exit code on, without a stack trace of this script.
process.exitCode = spawnSync(await cli(), ['build'], { cwd: project, stdio: 'inherit' }).status ?? 1;
