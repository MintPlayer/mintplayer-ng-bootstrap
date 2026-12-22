/**
 * Files out of a drop, folders included (#517). Two steps, because a browser empties `dataTransfer.items` as soon
 * as the `drop` handler returns:
 *
 *   const taken = takeEntries(event.dataTransfer);          // in the handler, before anything asynchronous
 *   const { found, unreadable } = await readEntries(taken);  // walks the folders
 *
 * No file is read: a `File` is a reference until somebody asks for its contents.
 */

/** A file and its place below what was dropped or chosen: `project/a Files/scan.rwcx`. */
export interface FoundFile {
  readonly file: File;
  readonly path: string;
}

export interface FoundFiles {
  /** In the order of the tree. */
  readonly found: readonly FoundFile[];
  /** The paths of the files and folders that couldn't be read. */
  readonly unreadable: readonly string[];
}

type TakenItem = FoundFile | FileSystemEntry;

export interface TakenEntries {
  readonly items: readonly TakenItem[];
  /** The folder's name when the drop is one folder and nothing else. */
  readonly folder: string | null;
  /** The files, when there is nothing to walk; null when `readEntries` has to. */
  readonly files: readonly FoundFile[] | null;
}

const NOTHING: FoundFiles = { found: [], unreadable: [] };

const isEntry = (item: TakenItem): item is FileSystemEntry => 'fullPath' in item;

/** `fullPath` starts with a slash, `webkitRelativePath` doesn't: a dropped and a chosen file have the same path. */
const pathOf = (entry: FileSystemEntry): string => entry.fullPath.replace(/^\//, '');

/** The files of a `FileList`. A chosen folder's have a relative path; a file on its own has its name. */
export function listFiles(list: FileList | null | undefined, chosen = false): FoundFile[] {
  return Array.from({ length: list?.length ?? 0 }, (_, i) => list!.item(i))
    .filter((file): file is File => !!file)
    .map((file) => ({ file, path: (chosen && file.webkitRelativePath) || file.name }));
}

/** Everything a drop holds. Call it in the `drop` handler, before the first `await`. */
export function takeEntries(data: DataTransfer | null | undefined): TakenEntries {
  const dropped = Array.from(data?.items ?? []).filter((item) => item.kind === 'file');
  const items = dropped.some((item) => typeof item.webkitGetAsEntry === 'function')
    ? dropped.flatMap((item): TakenItem[] => {
        const entry = item.webkitGetAsEntry();
        // Chromium gives no entry for a drop made in script, but the file is there.
        const file = entry?.isDirectory ? null : item.getAsFile();
        return file ? [{ file, path: file.name }] : entry ? [entry] : [];
      })
    : listFiles(data?.files);
  const [first] = items;
  return {
    items,
    folder: items.length === 1 && isEntry(first) && first.isDirectory ? first.name : null,
    files: items.some(isEntry) ? null : (items as FoundFile[]),
  };
}

/**
 * One batch after another, until an empty one. Never two at once on one reader: Chromium refuses the second, and
 * Firefox answers it with an empty batch, which looks like the end of the folder.
 */
async function readFolder(folder: FileSystemDirectoryEntry): Promise<{ children: FileSystemEntry[]; failed: boolean }> {
  const children: FileSystemEntry[] = [];
  try {
    const reader = folder.createReader();
    const next = () => new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    for (let batch = await next(); batch.length; batch = await next()) children.push(...batch);
    return { children, failed: false };
  } catch {
    // What came before the failure still counts.
    return { children, failed: true };
  }
}

const join = (parts: readonly FoundFiles[]): FoundFiles => ({
  found: parts.flatMap((part) => part.found),
  unreadable: parts.flatMap((part) => part.unreadable),
});

async function walk(entry: FileSystemEntry, signal?: AbortSignal): Promise<FoundFiles> {
  if (signal?.aborted) return NOTHING;
  const path = pathOf(entry);
  if (!entry.isDirectory) {
    try {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      return { found: [{ file, path }], unreadable: [] };
    } catch {
      return { found: [], unreadable: [path] };
    }
  }
  const { children, failed } = await readFolder(entry as FileSystemDirectoryEntry);
  const below = await Promise.all(children.map((child) => walk(child, signal)));
  return join([{ found: [], unreadable: failed ? [path] : [] }, ...below]);
}

/**
 * Walks the folders of a drop. Never rejects: what can't be read is named in `unreadable`. The order is that of the
 * tree, whichever read ends first. An aborted `signal` stops the walk; its result is then incomplete.
 */
export async function readEntries(taken: TakenEntries, signal?: AbortSignal): Promise<FoundFiles> {
  return join(await Promise.all(taken.items.map((item) =>
    isEntry(item) ? walk(item, signal) : { found: [item], unreadable: [] })));
}
