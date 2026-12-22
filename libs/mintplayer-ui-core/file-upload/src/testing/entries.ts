/**
 * Made-up file system entries for the specs (#517): jsdom has no `DataTransfer` and no entries. A reader gives a
 * folder in batches of 100 and refuses a second call while one is pending, as Chromium does.
 */

const later = (run: () => void, turns = 1): void => {
  void Promise.resolve().then(() => (turns > 1 ? later(run, turns - 1) : run()));
};

export interface MadeUp {
  readonly name: string;
  /** Builds the entry below `parent` (`''` at the top). */
  at(parent: string): FileSystemEntry;
}

/** A file. `fails`: `file()` reports an error. `turns`: how many microtasks reading takes. */
export const aFile = (name: string, o: { fails?: boolean; turns?: number } = {}): MadeUp => ({
  name,
  at: (parent) => ({
    name,
    isFile: true,
    isDirectory: false,
    fullPath: `${parent}/${name}`,
    file: (ok: (file: File) => void, no: (error: unknown) => void) =>
      later(() => (o.fails ? no(new DOMException('gone', 'NotFoundError')) : ok(new File(['x'], name))), o.turns),
  }) as unknown as FileSystemEntry,
});

/** A folder. `failsAt`: the batch, from 0, that reports an error. `log` collects the batch sizes. */
export const aFolder = (name: string, children: readonly MadeUp[], o: { failsAt?: number; log?: number[] } = {}): MadeUp => ({
  name,
  at: (parent) => {
    const fullPath = `${parent}/${name}`;
    return {
      name,
      isFile: false,
      isDirectory: true,
      fullPath,
      createReader: () => {
        let at = 0;
        let batch = 0;
        let pending = false;
        return {
          readEntries: (ok: (entries: FileSystemEntry[]) => void, no: (error: unknown) => void) => {
            if (pending) return no(new DOMException('busy', 'InvalidStateError'));
            pending = true;
            later(() => {
              pending = false;
              if (batch++ === o.failsAt) return no(new DOMException('gone', 'NotFoundError'));
              const entries = children.slice(at, (at += 100)).map((child) => child.at(fullPath));
              if (entries.length) o.log?.push(entries.length);
              ok(entries);
            });
          },
        };
      },
    } as unknown as FileSystemEntry;
  },
});

/** A `FileList` stand-in. */
export const aList = (...files: (File | null)[]): FileList =>
  ({ length: files.length, item: (i: number) => files[i] ?? null }) as unknown as FileList;

/** What a drop carries. `end()` empties it, as the browser does once the handler has returned. */
export function aDrop(...dropped: readonly MadeUp[]): { data: DataTransfer; end: () => void } {
  const items = dropped.map((made) => {
    const entry = made.at('');
    return { kind: 'file', webkitGetAsEntry: () => entry, getAsFile: () => new File(['x'], made.name) };
  });
  const files = aList(...dropped.map((made) => new File([], made.name)));
  return { data: { items, files, dropEffect: 'none' } as unknown as DataTransfer, end: () => void (items.length = 0) };
}
