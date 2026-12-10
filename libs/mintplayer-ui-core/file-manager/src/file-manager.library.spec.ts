/**
 * #479 (docs/prd/file-manager-libraries-479.md): the pure helpers of the file
 * manager for folder-organised libraries. Written before the code (plan M1):
 * red until the milestone named in each describe lands.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_FILE_MANAGER_MESSAGES as M,
  acceptsFile,
  fileManagerColumns,
  fileManagerCommands,
  folderEntries,
  formatDate,
  formatSize,
  insideSources,
  isNameClash,
  sameName,
  type FileManagerColumn,
  type FileSystemNode,
} from './file-manager';

const TREE: FileSystemNode[] = [
  { id: 'docs', parentId: null, name: 'Documents', type: 'folder', modifiedAt: '2026-05-01T10:00:00Z' },
  { id: 'pics', parentId: null, name: 'Pictures', type: 'folder', modifiedAt: '2026-04-01T10:00:00Z' },
  { id: 'readme', parentId: null, name: 'readme.txt', type: 'file', size: 512, mimeType: 'Text', modifiedAt: '2026-06-01T10:00:00Z' },
  { id: 'big', parentId: null, name: 'big.bin', type: 'file', size: 10_000, mimeType: 'Binary', modifiedAt: '2026-03-01T10:00:00Z' },
  { id: 'work', parentId: 'docs', name: 'Work', type: 'folder' },
  { id: 'notes', parentId: 'docs', name: 'notes.md', type: 'file', size: 2048 },
  { id: 'report', parentId: 'work', name: 'report.pdf', type: 'file', size: 5_242_880 },
];

const ids = (nodes: readonly { id: string }[]) => nodes.map((n) => n.id);
const file = (name: string, o: Partial<FileSystemNode> = {}): FileSystemNode => ({ id: name, parentId: null, name, type: 'file', ...o });

describe('insideSources (M2, D1)', () => {
  it('is true for a source and for every folder below one', () => {
    expect(insideSources(TREE, ['docs'], 'docs')).toBe(true);
    expect(insideSources(TREE, ['docs'], 'work')).toBe(true);
    expect(insideSources(TREE, ['pics', 'docs'], 'work')).toBe(true);
  });

  it('is false for the root, a sibling, and the folder a file source lives in', () => {
    expect(insideSources(TREE, ['docs'], null)).toBe(false);
    expect(insideSources(TREE, ['docs'], 'pics')).toBe(false);
    expect(insideSources(TREE, ['notes'], 'docs')).toBe(false);
  });

  it('ends on a cycle in the data', () => {
    const cyclic: FileSystemNode[] = [
      { id: 'a', parentId: 'b', name: 'a', type: 'folder' },
      { id: 'b', parentId: 'a', name: 'b', type: 'folder' },
    ];
    expect(insideSources(cyclic, ['x'], 'a')).toBe(false);
    expect(insideSources(cyclic, ['b'], 'a')).toBe(true);
  });
});

describe('fileManagerCommands and the open folder (M2, D1 and D2)', () => {
  const context = (o: Partial<Parameters<typeof fileManagerCommands>[2]> = {}) => ({
    nodes: TREE,
    folderId: null,
    clipboard: null,
    allowUpload: true,
    ...o,
  });

  it('disables Paste into a source or below one, after a cut and after a copy', () => {
    for (const mode of ['cut', 'copy'] as const) {
      const into = (folderId: string) => fileManagerCommands(true, [], context({ folderId, clipboard: { mode, ids: ['docs'] } })).enabled.paste;
      expect([into('docs'), into('work'), into('pics')]).toEqual([false, false, true]);
    }
  });

  it("follows the open folder's own paste, newFolder and upload flags", () => {
    const locked = TREE.map((n) => (n.id === 'docs' ? { ...n, allowOperations: { paste: false, newFolder: false, upload: false } } : n));
    const inDocs = fileManagerCommands(true, [], context({ nodes: locked, folderId: 'docs', clipboard: { mode: 'copy', ids: ['readme'] } }));
    expect(inDocs.offered).toMatchObject({ paste: true, newFolder: true, upload: true });
    expect(inDocs.enabled).toMatchObject({ paste: false, newFolder: false, upload: false });
    const inWork = fileManagerCommands(true, [], context({ nodes: locked, folderId: 'work', clipboard: { mode: 'copy', ids: ['readme'] } }));
    expect(inWork.enabled).toMatchObject({ paste: true, newFolder: true, upload: true });
    const atRoot = fileManagerCommands(true, [], context({ nodes: locked, clipboard: { mode: 'copy', ids: ['notes'] } }));
    expect(atRoot.enabled).toMatchObject({ paste: true, newFolder: true, upload: true });
  });

  it('never lets a folder widen a refusing component-wide flag', () => {
    const open = TREE.map((n) => (n.id === 'docs' ? { ...n, allowOperations: { newFolder: true } } : n));
    expect(fileManagerCommands({ newFolder: false }, [], context({ nodes: open, folderId: 'docs' })).enabled.newFolder).toBe(false);
  });

  it('offers Upload only with allowUpload, and lets allowOperations refuse it', () => {
    expect(fileManagerCommands(true, [], context({ allowUpload: false })).offered.upload).toBe(false);
    expect(fileManagerCommands({ upload: false }, [], context()).offered.upload).toBe(false);
    expect(fileManagerCommands(true, [], context()).enabled.upload).toBe(true);
  });

  it('enables Paste only with a clipboard', () => {
    expect(fileManagerCommands(true, [], context()).enabled.paste).toBe(false);
  });
});

describe('folderEntries ordering (M2, D3)', () => {
  it('keeps folders first under every sort column and direction', () => {
    const columns = ['name', 'size', 'modifiedAt', 'type'];
    const directions = ['ascending', 'descending'] as const;
    columns.forEach((property) =>
      directions.forEach((direction) =>
        expect(folderEntries(TREE, null, '', [{ property, direction }]).map((n) => n.type), `${property} ${direction}`).toEqual([
          'folder',
          'folder',
          'file',
          'file',
        ]),
      ),
    );
  });

  it('sorts each group by the column', () => {
    expect(ids(folderEntries(TREE, null, '', [{ property: 'modifiedAt', direction: 'descending' }]))).toEqual(['docs', 'pics', 'readme', 'big']);
    expect(ids(folderEntries(TREE, null, '', [{ property: 'name', direction: 'descending' }]))).toEqual(['pics', 'docs', 'readme', 'big']);
    expect(ids(folderEntries(TREE, null, '', [{ property: 'size', direction: 'ascending' }]))).toEqual(['pics', 'docs', 'readme', 'big']);
  });

  it("sorts folders by their item count under Size (D18)", () => {
    // docs holds two children, pics none.
    expect(ids(folderEntries(TREE, null, '', [{ property: 'size', direction: 'descending' }])).slice(0, 2)).toEqual(['docs', 'pics']);
  });

  it('compares names naturally and without case', () => {
    const files = ['file10.txt', 'file2.txt', 'File1.txt'].map((name) => file(name));
    expect(folderEntries(files, null, '', []).map((n) => n.name)).toEqual(['File1.txt', 'file2.txt', 'file10.txt']);
  });

  it("sorts by a column object's value, node.meta when it has none, numbers numerically (D6)", () => {
    const drawings = [
      file('A', { id: 'a', meta: { entities: 80 } }),
      file('B', { id: 'b', meta: { entities: 1200 } }),
      file('C', { id: 'c', meta: { entities: 300 } }),
    ];
    const entities: FileManagerColumn[] = ['name', { name: 'entities', label: 'Entities' }];
    expect(ids(folderEntries(drawings, null, '', [{ property: 'entities', direction: 'ascending' }], { columns: entities }))).toEqual(['a', 'c', 'b']);
    const kind: FileManagerColumn[] = [{ name: 'kind', label: 'Kind', value: (n) => (n.id === 'c' ? 'alpha' : 'zulu') }];
    expect(ids(folderEntries(drawings, null, '', [{ property: 'kind', direction: 'ascending' }], { columns: kind }))[0]).toBe('c');
  });
});

describe('formatting in the app\'s locale (M2, D4)', () => {
  const at = (modifiedAt: string | undefined) => file('x', { modifiedAt });
  const intl = (locale: string, options: Intl.DateTimeFormatOptions, value: string) => new Intl.DateTimeFormat(locale, options).format(new Date(value));
  const iso = '2026-12-08T14:05:00Z';

  it('shows the date and the time, in the given locale and zone', () => {
    expect(formatDate(at(iso), { locale: 'nl-BE', timeZone: 'Europe/Brussels' })).toBe(
      intl('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' }, iso),
    );
    expect(formatDate(at(iso), { locale: 'en', timeZone: 'UTC' })).toBe(intl('en', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }, iso));
    expect(formatDate(at(iso), { locale: 'en', timeZone: 'UTC' })).toMatch(/2:05/);
  });

  it('formats as en without a locale, whatever the runtime default', () => {
    expect(formatDate(at(iso), { timeZone: 'UTC' })).toBe(intl('en', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }, iso));
    expect(formatDate(at(iso), { locale: null, timeZone: 'UTC' })).toBe(intl('en', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }, iso));
  });

  it('shows a date-only value as that same date in every zone', () => {
    const day = intl('en', { dateStyle: 'short', timeZone: 'UTC' }, '2026-05-04T00:00:00Z');
    expect(formatDate(at('2026-05-04'), { locale: 'en', timeZone: 'America/New_York' })).toBe(day);
    expect(formatDate(at('2026-05-04'), { locale: 'en', timeZone: 'Asia/Tokyo' })).toBe(day);
  });

  it('keeps an unparseable value, and a dash for none', () => {
    expect(formatDate(at('yesterday'), { locale: 'en' })).toBe('yesterday');
    expect(formatDate(at(undefined))).toBe('—');
  });

  it("formats sizes with the locale's decimal separator", () => {
    const sized = (size: number) => file('f', { size });
    expect(formatSize(sized(2048), { locale: 'nl' })).toBe('2,0 kB');
    expect(formatSize(sized(2048), { locale: 'en' })).toBe('2.0 kB');
    expect(formatSize(sized(2048))).toBe('2.0 kB');
    expect(formatSize(sized(1_234), { locale: 'en' })).toBe('1.2 kB');
    expect(formatSize(sized(1.5 * 1024 * 1024 * 1024), { locale: 'de' })).toBe('1,50 GB');
    expect(formatSize(sized(512), { locale: 'nl' })).toBe('512 B');
  });
});

describe('sameName (M2, D5)', () => {
  it('compares exactly', () => {
    expect(sameName('Gent', 'Gent', 'exact')).toBe(true);
    expect(sameName('gent', 'Gent', 'exact')).toBe(false);
  });

  it('ignores case but not accents when case-insensitive', () => {
    expect(sameName('gent', 'GENT', 'case-insensitive')).toBe(true);
    expect(sameName('Gént', 'gent', 'case-insensitive')).toBe(false);
    expect(sameName('Gent', 'Gent noord', 'case-insensitive')).toBe(false);
  });
});

describe('isNameClash (D5, the namesClash input)', () => {
  const drawing: FileSystemNode = { id: 'd', parentId: null, name: 'Gent', type: 'file' };
  const folder: FileSystemNode = { id: 'f', parentId: null, name: 'Gent', type: 'folder' };
  const foldersOnly = (a: { type: string }, b: FileSystemNode) => a.type === 'folder' && b.type === 'folder';

  it('clashes on every same-name pair without a predicate, as on Windows', () => {
    expect(isNameClash({ name: 'Gent', type: 'file' }, drawing, { comparison: 'exact' })).toBe(true);
    expect(isNameClash({ name: 'Gent', type: 'folder' }, drawing, { comparison: 'exact' })).toBe(true);
    expect(isNameClash({ name: 'gent', type: 'file' }, drawing, { comparison: 'exact' })).toBe(false);
  });

  it('asks the predicate only about names that are the same', () => {
    const predicate = vi.fn(foldersOnly);
    expect(isNameClash({ name: 'Brugge', type: 'folder' }, folder, { comparison: 'exact', predicate })).toBe(false);
    expect(predicate).not.toHaveBeenCalled();
    expect(isNameClash({ name: 'GENT', type: 'folder' }, folder, { comparison: 'case-insensitive', predicate })).toBe(true);
    expect(predicate).toHaveBeenCalledWith({ name: 'GENT', type: 'folder' }, folder);
  });

  it('lets file names repeat when the predicate keeps only folder names unique', () => {
    const options = { comparison: 'exact' as const, predicate: foldersOnly };
    expect(isNameClash({ name: 'Gent', type: 'file' }, drawing, options)).toBe(false);
    expect(isNameClash({ name: 'Gent', type: 'folder' }, drawing, options)).toBe(false);
    expect(isNameClash({ name: 'Gent', type: 'folder' }, folder, options)).toBe(true);
  });
});

describe('fileManagerColumns (M3, D6)', () => {
  const kind: FileManagerColumn = { name: 'kind', label: 'Kind' };

  it('shows the four built-ins without columns', () => {
    expect(fileManagerColumns(M).map((c) => c.name)).toEqual(['name', 'size', 'modifiedAt', 'type']);
    expect(fileManagerColumns(M, null)).toBe(fileManagerColumns(M));
  });

  it("follows the given order, built-in names and column objects alike", () => {
    expect(fileManagerColumns(M, ['name', kind, 'modifiedAt']).map((c) => [c.name, c.label])).toEqual([
      ['name', M.name],
      ['kind', 'Kind'],
      ['modifiedAt', M.modified],
    ]);
  });

  it('always shows the name, first when missing', () => {
    expect(fileManagerColumns(M, [kind, 'size']).map((c) => c.name)).toEqual(['name', 'kind', 'size']);
  });

  it('lets a column object replace the built-in of its name', () => {
    expect(fileManagerColumns(M, ['name', { name: 'modifiedAt', label: 'Changed' }])[1]).toMatchObject({ name: 'modifiedAt', label: 'Changed' });
  });

  it('sorts column objects unless told not to', () => {
    const [, sortable, fixed] = fileManagerColumns(M, ['name', kind, { name: 'crs', label: 'CRS', sortable: false }]);
    expect([sortable.sortable, fixed.sortable]).toEqual([true, false]);
  });

  it('keeps one array per messages and columns, so the datatable keeps its widths', () => {
    const columns: FileManagerColumn[] = ['name', kind];
    expect(fileManagerColumns(M, columns)).toBe(fileManagerColumns(M, columns));
    expect(fileManagerColumns(M, [...columns])).not.toBe(fileManagerColumns(M, columns));
  });
});

describe('acceptsFile (M5, D9)', () => {
  const f = (name: string, type = '') => ({ name, type });

  it('accepts every file without a list', () => {
    expect([null, '', '  '].map((accept) => acceptsFile(accept, f('notes.txt', 'text/plain')))).toEqual([true, true, true]);
  });

  it('matches extensions without case, MIME types exactly and type wildcards', () => {
    const accept = '.dwg, .DXF ,image/*,application/pdf';
    expect(acceptsFile(accept, f('Gent.dwg'))).toBe(true);
    expect(acceptsFile(accept, f('Gent.Dxf'))).toBe(true);
    expect(acceptsFile(accept, f('photo.jpeg', 'image/jpeg'))).toBe(true);
    expect(acceptsFile(accept, f('scan', 'application/pdf'))).toBe(true);
    expect(acceptsFile(accept, f('notes.txt', 'text/plain'))).toBe(false);
    expect(acceptsFile(accept, f('Gent.dwg.zip', 'application/zip'))).toBe(false);
    expect(acceptsFile(accept, f('dwg'))).toBe(false);
  });
});

describe('the default delete confirmation (M4, D16)', () => {
  it('names one node and counts several', () => {
    expect(M.deleteConfirm([TREE[0]])).toBe('Delete "Documents"?');
    expect(M.deleteConfirm([TREE[0], TREE[2]])).toBe('Delete 2 items?');
  });
});

describe('folderEntries search scope (M8, D17)', () => {
  it('searches the open folder and everything below it when the scope is all (M0 Q7)', () => {
    expect(ids(folderEntries(TREE, null, 'rep', [], { scope: 'all' }))).toEqual(['report']);
    expect(ids(folderEntries(TREE, 'docs', 'NOT', [], { scope: 'all' }))).toEqual(['notes']);
    expect(ids(folderEntries(TREE, 'docs', 'rep', [], { scope: 'all' }))).toEqual(['report']);
    // notes.md lives in Documents, beside Work, not below it.
    expect(ids(folderEntries(TREE, 'work', 'NOT', [], { scope: 'all' }))).toEqual([]);
  });

  it('lists the open folder without a query', () => {
    expect(ids(folderEntries(TREE, 'docs', '', [], { scope: 'all' }))).toEqual(['work', 'notes']);
  });

  it('searches the open folder only by default', () => {
    expect(folderEntries(TREE, null, 'rep', [])).toEqual([]);
  });
});

describe("a folder's item count (M8, D18)", () => {
  it("counts a folder's children", () => {
    expect([0, 1, 2].map((itemCount) => formatSize(TREE[0], { itemCount }))).toEqual(['0 items', '1 item', '2 items']);
  });

  it('shows a dash while the children are unknown', () => {
    expect(formatSize(TREE[0])).toBe('—');
    expect(formatSize(TREE[0], { itemCount: null })).toBe('—');
  });

  it('takes the words from the messages', () => {
    expect(formatSize(TREE[0], { itemCount: 3, messages: { ...M, itemCount: (n: number) => `${n} stuks` } })).toBe('3 stuks');
  });
});
