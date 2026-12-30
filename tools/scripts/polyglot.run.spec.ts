import { basename } from 'node:path';

/**
 * The script itself, with nothing real behind it: no network, no disk, no compiler. `disk` holds the paths that exist, and the
 * checksum is whatever `sum` says.
 */
const disk = vi.hoisted(() => new Set<string>());
const fake = vi.hoisted(() => ({ sum: '', holdsCli: true, removed: [] as string[], spawned: [] as string[][], status: 0 as number | null }));
const cliName = process.platform === 'win32' ? 'polyglot.exe' : 'polyglot';

vi.mock('node:fs', () => ({
  existsSync: (p: string) => p.endsWith('pgconfig.json') ? !p.includes('nowhere') : disk.has(p),
  mkdirSync: () => undefined,
  mkdtempSync: (p: string) => `${p}x`,
  writeFileSync: () => undefined,
  chmodSync: () => undefined,
  readdirSync: (dir: string) => (fake.holdsCli ? [{ isFile: () => true, name: cliName, parentPath: dir }] : []),
  renameSync: (_: string, to: string) => void disk.add(to),
  rmSync: (p: string) => void fake.removed.push(p),
}));
vi.mock('node:child_process', () => ({
  execFileSync: () => undefined,
  spawnSync: (file: string, args: string[]) => {
    fake.spawned.push([file, ...args]);
    return { status: fake.status };
  },
}));
vi.mock('node:crypto', () => ({ createHash: () => ({ update: () => ({ digest: () => fake.sum }) }) }));

/** The sums in the script, by platform. */
const sums = async (): Promise<string> => {
  const { readFileSync } = await vi.importActual<typeof import('node:fs')>('node:fs');
  const { join } = await vi.importActual<typeof import('node:path')>('node:path');
  const line = readFileSync(join(__dirname, 'polyglot.mjs'), 'utf8').split('\n').find((l) => l.includes(`'${process.platform}-${process.arch}'`))!;
  return /[0-9a-f]{64}/.exec(line)![0];
};
const answer = (status: number) => ({ ok: status < 400, status, arrayBuffer: async () => new ArrayBuffer(4) });
const run = async (project = 'libs/mintplayer-ui-core') => {
  vi.resetModules();
  process.argv = [argv[0], 'polyglot.mjs', project];
  await import('./polyglot.mjs');
  return process.exitCode;
};
const { argv, exitCode } = process;

beforeEach(async () => {
  disk.clear();
  Object.assign(fake, { sum: await sums(), holdsCli: true, removed: [], spawned: [], status: 0 });
  // Vitest's copy of the environment tells cases apart, Windows doesn't.
  vi.stubEnv('SystemRoot', 'C:/Windows');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
  process.argv = argv;
  process.exitCode = exitCode;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('polyglot.mjs, run', () => {
  it('downloads once, builds, and passes the exit code of the compiler on', async () => {
    const fetched = vi.fn(async () => answer(200));
    vi.stubGlobal('fetch', fetched);
    expect(await run()).toBe(0);
    expect([fetched.mock.calls.length, fake.removed.length, basename(fake.spawned[0][0]), fake.spawned[0][1]]).toEqual([1, 1, cliName, 'build']);
    fake.status = 3;
    expect(await run()).toBe(3);
    fake.status = null;
    expect(await run()).toBe(1);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('tries again after a hiccup, and gives up after three', async () => {
    const fetched = vi.fn().mockResolvedValueOnce(answer(503)).mockRejectedValueOnce(new Error('reset')).mockResolvedValue(answer(200));
    vi.stubGlobal('fetch', fetched);
    await run();
    expect(fetched).toHaveBeenCalledTimes(3);
    disk.clear();
    vi.stubGlobal('fetch', vi.fn(async () => answer(503)));
    await expect(run()).rejects.toThrow('HTTP 503');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('reset'); }));
    await expect(run()).rejects.toThrow('reset');
  });

  it('runs nothing that is not what was pinned', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(200)));
    const right = fake.sum;
    fake.sum = 'other';
    await expect(run()).rejects.toThrow('sha256 is other');
    fake.sum = right;
    fake.holdsCli = false;
    await expect(run()).rejects.toThrow('holds no');
    expect(fake.removed).toHaveLength(1);
    expect(fake.spawned).toEqual([]);
  });

  it('says so when the folder has no project', async () => {
    await expect(run('nowhere')).rejects.toThrow('No pgconfig.json');
  });
});
