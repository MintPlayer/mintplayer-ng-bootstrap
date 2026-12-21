import { describe, expect, it } from 'vitest';
import { listFiles, readEntries, takeEntries } from './read-entries';
import { aDrop, aFile, aFolder, aList, type MadeUp } from './testing/entries';

const read = async (...dropped: MadeUp[]) => {
  const { data, end } = aDrop(...dropped);
  const taken = takeEntries(data);
  end();
  const { found, unreadable } = await readEntries(taken);
  return { paths: found.map((f) => f.path), names: found.map((f) => f.file.name), unreadable };
};

describe('readEntries', () => {
  it('walks nested folders, and takes a file beside one', async () => {
    const files = aFolder('a Files', [aFolder('SdeDatabase.rwi', [aFile('scan.rwcx')]), aFolder('empty', []), aFile('é #1.txt')]);
    expect(await read(aFile('a.job'), files)).toEqual({
      paths: ['a.job', 'a Files/SdeDatabase.rwi/scan.rwcx', 'a Files/é #1.txt'],
      names: ['a.job', 'scan.rwcx', 'é #1.txt'],
      unreadable: [],
    });
  });

  it('reads a large folder batch by batch', async () => {
    const log: number[] = [];
    const photos = Array.from({ length: 250 }, (_, i) => aFile(`p${i}.jpg`));
    const { paths, unreadable } = await read(aFolder('photos', photos, { log }));
    expect(paths).toHaveLength(250);
    expect(paths[249]).toBe('photos/p249.jpg');
    expect(log).toEqual([100, 100, 50]);
    expect(unreadable).toEqual([]);
  });

  it('keeps the order of the tree when the reads end out of order', async () => {
    const { paths } = await read(aFolder('p', [aFile('slow', { turns: 20 }), aFolder('sub', [aFile('x')]), aFile('quick')]));
    expect(paths).toEqual(['p/slow', 'p/sub/x', 'p/quick']);
  });

  it('names what cannot be read, and gives the rest', async () => {
    const many = Array.from({ length: 150 }, (_, i) => aFile(`${i}`));
    const { paths, unreadable } = await read(
      aFolder('p', [aFile('gone', { fails: true }), aFile('kept'), aFolder('shut', [aFile('x')], { failsAt: 0 }), aFolder('half', many, { failsAt: 1 })]),
    );
    expect(unreadable).toEqual(['p/gone', 'p/shut', 'p/half']);
    // The batch before the failure still counts.
    expect(paths).toHaveLength(1 + 100);
    expect(paths[0]).toBe('p/kept');
  });

  it('stops when the signal is aborted', async () => {
    const abort = new AbortController();
    const reading = readEntries(takeEntries(aDrop(aFolder('p', [aFile('a')])).data), abort.signal);
    abort.abort();
    expect(await reading).toEqual({ found: [], unreadable: [] });
  });
});

describe('takeEntries', () => {
  it('names the folder only when it is all there is', () => {
    const folder = aFolder('p', []);
    expect(takeEntries(aDrop(folder).data)).toMatchObject({ folder: 'p', files: null });
    expect(takeEntries(aDrop(folder, aFile('a.job')).data).folder).toBeNull();
    expect(takeEntries(aDrop(folder, aFolder('q', [])).data).folder).toBeNull();
    expect(takeEntries(aDrop(aFile('a.job')).data).folder).toBeNull();
  });

  it('has the files at once when there is no folder, also without an entry', () => {
    const file = new File(['x'], 'a.txt');
    const items = [
      { kind: 'string', webkitGetAsEntry: () => null, getAsFile: () => null },
      { kind: 'file', webkitGetAsEntry: () => null, getAsFile: () => file },
      { kind: 'file', webkitGetAsEntry: () => null, getAsFile: () => null },
    ];
    expect(takeEntries({ items } as unknown as DataTransfer).files).toEqual([{ file, path: 'a.txt' }]);
  });

  it('walks a file entry that has no file to give at once', async () => {
    const item = { kind: 'file', webkitGetAsEntry: () => aFile('a.txt').at(''), getAsFile: () => null };
    const taken = takeEntries({ items: [item] } as unknown as DataTransfer);
    expect(taken.files).toBeNull();
    expect((await readEntries(taken)).found.map((f) => f.path)).toEqual(['a.txt']);
  });

  it('falls back to the files without the entries API', () => {
    const file = new File(['x'], 'a.txt');
    const items = [{ kind: 'file', getAsFile: () => file }];
    expect(takeEntries({ items, files: aList(file) } as unknown as DataTransfer).files).toEqual([{ file, path: 'a.txt' }]);
    expect(takeEntries({ files: aList(file) } as unknown as DataTransfer).files).toHaveLength(1);
    expect(takeEntries(null).files).toEqual([]);
  });
});

describe('listFiles', () => {
  it('takes the relative path of a chosen file only', () => {
    const file = Object.defineProperty(new File(['x'], 'a.job'), 'webkitRelativePath', { value: 'p/a.job' });
    expect(listFiles(aList(file), true)[0].path).toBe('p/a.job');
    expect(listFiles(aList(file))[0].path).toBe('a.job');
    expect(listFiles(aList(new File([], 'b'), null), true).map((f) => f.path)).toEqual(['b']);
    expect(listFiles(null)).toEqual([]);
  });
});
