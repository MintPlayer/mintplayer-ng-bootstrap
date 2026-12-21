import { applyBag, el, hostCore } from '../../_conformance/host-core';
import { connectFileUpload, fileUploadCore, formatBytes, toUploads, type FileUpload, type FileUploadInputs, type FileUploadView } from './file-upload.core';
import { aDrop, aFile, aFolder, aList as list, type MadeUp } from './testing/entries';

const file = (name: string, size = 10) => new File(['x'.repeat(size)], name);

/** jsdom has no DragEvent: an Event carrying a dataTransfer. */
const drag = (type: string, o: { files?: FileList; data?: DataTransfer; relatedTarget?: Node | null; transfer?: boolean } = {}) => {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'dataTransfer', { value: o.transfer === false ? null : o.data ?? { dropEffect: 'none', files: o.files } });
  Object.defineProperty(ev, 'relatedTarget', { value: o.relatedTarget ?? null });
  return ev;
};

const inputs = (o: Partial<FileUploadInputs> = {}): FileUploadInputs => ({
  files: [],
  name: null,
  accept: null,
  multiple: true,
  disabled: false,
  folders: false,
  listed: null,
  dropFilesCaption: 'Drop',
  browseFilesCaption: 'Browse',
  browseFolderCaption: 'Browse folder',
  readingFolderCaption: 'Reading',
  label: 'Upload',
  inputLabel: 'Files',
  folderInputLabel: 'Folder',
  fileAddedAnnouncement: (n) => `${n} added`,
  filesAddedAnnouncement: (c) => `${c} files added`,
  folderAddedAnnouncement: (n, c) => `${c} files from ${n}`,
  progressLabel: (n) => `Uploading ${n}`,
  formatSize: null,
  ...o,
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

function mount(o: Partial<FileUploadInputs> = {}) {
  const markup = ({ view }: { view: FileUploadView }, host: HTMLElement) => {
    applyBag(host, view.root);
    return [el('div', view.zone, el('input', view.input), el('span', view.caption, view.dropFilesCaption), view.folder && el('input', view.folder.input)), el('ul', view.list)];
  };
  const h = hostCore(fileUploadCore, inputs(o), { models: ['files'], markup });
  h.attach();
  const zone = () => h.host.querySelector<HTMLElement>('.dropzone')!;
  const input = () => h.host.querySelector<HTMLInputElement>('input')!;
  const choose = (files: FileList) => {
    return chooseIn(input(), files);
  };
  const chooseIn = (field: HTMLInputElement, files: FileList) => {
    Object.defineProperty(field, 'files', { value: files, configurable: true });
    field.dispatchEvent(new Event('change', { bubbles: true }));
    return field;
  };
  const chooseFolder = (files: FileList) => chooseIn(h.host.querySelector<HTMLInputElement>('.dropzone-folder-input')!, files);
  /** Drops, and empties the drop when the handler has returned, as a browser does. */
  const drop = (...dropped: MadeUp[]) => {
    const { data, end } = aDrop(...dropped);
    zone().dispatchEvent(drag('drop', { data }));
    end();
  };
  return { ...h, zone, input, choose, chooseFolder, drop };
}

const announced = () => document.querySelector('[data-mp-page-announcer="polite"]')?.textContent;

describe('file upload helpers', () => {
  it('formats sizes and numbers uploads on', () => {
    expect(formatBytes(0)).toBe('0 Bytes');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(1536, -1)).toBe('2 KB');
    expect(formatBytes(0.5)).toBe('0.5 Bytes');
    expect(toUploads([])).toEqual([]);
    const a = { file: file('a'), path: 'p/a' };
    expect(toUploads([a])).toEqual([{ ...a, progress: 0, index: 0 }]);
    // Row 0 was removed, so the length (1) is a number that is taken.
    expect(toUploads([a], [{ ...a, progress: 0, index: 1 }])[0].index).toBe(2);
  });

  it('renders progress rows, clamped, with a consumer name and size formatter', () => {
    const uploads: FileUpload[] = [
      { file: file('a.txt', 100), path: 'a.txt', progress: 150, index: 0 },
      { file: file('empty.txt', 0), path: 'empty.txt', progress: -5, index: 1 },
    ];
    const view = connectFileUpload(inputs({ formatSize: (b) => `${b}b`, disabled: true }), uploads, true, 'f', true, 'Mine');
    expect(view.zone).toMatchObject({ 'aria-label': 'Mine', 'data-dragging': '', 'data-disabled': '' });
    expect(view.browse['class']).toContain('disabled');
    expect(view.rows[0]).toMatchObject({ size: '100b', barStyle: { '--mp-file-upload-progress': '100%' } });
    expect(view.rows[0].progress['aria-valuenow']).toBe('100');
    expect(view.rows[1].barStyle['--mp-file-upload-progress']).toBe('0%');
  });
});

describe('fileUploadCore', () => {
  it('adds chosen files, announces them and clears an unnamed input', () => {
    const h = mount();
    const field = h.choose(list(file('a.txt')));
    expect(h.state().files.map((f) => f.file.name)).toEqual(['a.txt']);
    expect(h.events('filesDropped')).toHaveLength(1);
    expect(h.changes('files')[0]).toHaveLength(1);
    vi.advanceTimersByTime(100);
    expect(announced()).toBe('a.txt added');
    expect(field.value).toBe('');

    h.choose(list(file('b'), file('c')));
    expect(h.state().files.map((f) => f.index)).toEqual([0, 1, 2]);
    vi.advanceTimersByTime(100);
    expect(announced()).toBe('2 files added');
    h.choose(list());
    expect(h.changes('files')).toHaveLength(2);
  });

  it('keeps a named input’s files for the form, and ignores other inputs', () => {
    const h = mount({ name: 'docs' });
    const clear = vi.fn();
    const field = h.input();
    Object.defineProperty(field, 'value', { set: clear, get: () => 'C:\\fakepath\\a', configurable: true });
    h.choose(list(file('a')));
    expect(clear).not.toHaveBeenCalled();
    const other = h.host.appendChild(el('input', { type: 'text' }));
    other.dispatchEvent(new Event('change', { bubbles: true }));
    expect(h.state().files).toHaveLength(1);
  });

  it('highlights while a file is dragged over, and adds dropped files', () => {
    const h = mount();
    const over = drag('dragover');
    h.zone().dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    expect(h.state().dragging).toBe(true);
    h.zone().dispatchEvent(drag('dragover'));
    h.zone().dispatchEvent(drag('dragover', { transfer: false }));
    // Leaving into its own child does not count; leaving the host does.
    h.zone().dispatchEvent(drag('dragleave', { relatedTarget: h.input() }));
    expect(h.state().dragging).toBe(true);
    h.zone().dispatchEvent(drag('dragleave', { relatedTarget: document.body }));
    expect(h.state().dragging).toBe(false);

    h.zone().dispatchEvent(drag('dragover'));
    const drop = drag('drop', { files: list(file('d')) });
    h.zone().dispatchEvent(drop);
    expect(drop.defaultPrevented).toBe(true);
    expect(h.state()).toMatchObject({ dragging: false });
    expect(h.state().files).toHaveLength(1);
    h.zone().dispatchEvent(drag('drop', { transfer: false }));
    expect(h.state().files).toHaveLength(1);
  });

  it('refuses drags and drops while disabled', () => {
    const h = mount({ disabled: true });
    const over = drag('dragover');
    h.zone().dispatchEvent(over);
    const drop = drag('drop', { files: list(file('d')) });
    h.zone().dispatchEvent(drop);
    expect(over.defaultPrevented || drop.defaultPrevented).toBe(false);
    expect(h.state()).toMatchObject({ dragging: false, files: [] });
  });

  it('follows the consumer’s list and stops listening once disposed', () => {
    const h = mount();
    const mine = [{ file: file('z'), path: 'z', progress: 1, index: 0 }];
    h.setInputs({ files: mine });
    expect(h.state().files).toBe(mine);
    h.setInputs({ files: mine });
    h.setInputs({ files: undefined as never });
    expect(h.state().files).toEqual([]);
    h.setInputs({ label: 'x' });
    const zone = h.zone();
    h.dispose();
    zone.dispatchEvent(drag('dragover'));
    expect(h.state().dragging).toBe(false);
  });
});

/** Lets a walk of made-up entries end: it takes microtasks only. */
const walked = async () => {
  await vi.waitFor(() => undefined);
  for (let i = 0; i < 200; i++) await Promise.resolve();
};

describe('fileUploadCore, folders (#517)', () => {
  const paths = (uploads: readonly FileUpload[]) => uploads.map((u) => u.path);
  const relative = (path: string) =>
    Object.defineProperty(file(path.split('/').at(-1)!), 'webkitRelativePath', { value: path });

  it('gives a chosen and a dropped folder the same paths, each in one emit', async () => {
    const h = mount({ folders: true });
    h.drop(aFolder('p', [aFile('a.job'), aFolder('a Files', [aFile('s.rwcx')])]));
    expect(h.events('filesDropped')).toEqual([]);
    expect(h.state().reading).toBe(1);
    await walked();
    expect(h.state().reading).toBe(0);
    expect(paths(h.events('filesDropped')[0])).toEqual(['p/a.job', 'p/a Files/s.rwcx']);
    vi.advanceTimersByTime(100);
    expect(announced()).toBe('2 files from p');

    const field = h.chooseFolder(list(relative('p/a.job'), relative('p/a Files/s.rwcx')));
    expect(field.value).toBe('');
    expect(h.events('filesDropped')).toHaveLength(2);
    expect(paths(h.events('filesDropped')[1])).toEqual(paths(h.events('filesDropped')[0]));
    expect(h.state().files.map((u) => u.index)).toEqual([0, 1, 2, 3]);
    expect(h.events('filesUnreadable')).toEqual([]);
  });

  it('takes a file beside a folder, and then names no folder', async () => {
    const h = mount({ folders: true });
    h.drop(aFile('a.job'), aFolder('a Files', [aFile('s.rwcx')]));
    await walked();
    expect(paths(h.state().files)).toEqual(['a.job', 'a Files/s.rwcx']);
    vi.advanceTimersByTime(100);
    expect(announced()).toBe('2 files added');
  });

  it('adds a drop without a folder at once', () => {
    const h = mount({ folders: true });
    h.drop(aFile('a.txt'));
    expect(paths(h.events('filesDropped')[0])).toEqual(['a.txt']);
    expect(h.state().reading).toBe(0);
  });

  it('leaves unlisted files out of the rows only', () => {
    const h = mount({ folders: true, listed: (u) => u.path.endsWith('.job') });
    h.chooseFolder(list(relative('p/a.job'), relative('p/photo.jpg')));
    expect(paths(h.events('filesDropped')[0])).toEqual(['p/a.job', 'p/photo.jpg']);
    expect(h.state().files).toHaveLength(2);
    expect(h.props().view.rows.map((r) => r.name)).toEqual(['a.job']);
    h.setInputs({ listed: null });
    expect(h.props().view.rows).toHaveLength(2);
  });

  it('names what could not be read, before the files', async () => {
    const h = mount({ folders: true });
    h.drop(aFolder('p', [aFile('gone', { fails: true }), aFile('kept')]));
    await walked();
    expect(h.emitted.map((e) => e.name)).toEqual(['filesUnreadable', 'filesDropped']);
    expect(h.events('filesUnreadable')).toEqual([['p/gone']]);
    expect(paths(h.state().files)).toEqual(['p/kept']);
  });

  it('says so when a folder is empty, but not when it could not be read', async () => {
    const h = mount({ folders: true });
    h.drop(aFolder('shut', [], { failsAt: 0 }));
    await walked();
    vi.advanceTimersByTime(100);
    expect(h.events('filesUnreadable')).toEqual([['shut']]);
    expect(announced() || null).toBeNull();
    h.drop(aFolder('empty', []));
    await walked();
    vi.advanceTimersByTime(100);
    expect(announced()).toBe('0 files from empty');
    expect(h.events('filesDropped')).toEqual([]);
  });

  it('takes a second gesture during a walk, and keeps what the consumer changed meanwhile', async () => {
    const h = mount({ folders: true });
    h.choose(list(file('old')));
    h.drop(aFolder('slow', [aFile('x', { turns: 60 })]));
    h.drop(aFolder('quick', [aFile('y')]));
    expect(h.state().reading).toBe(2);
    h.setInputs({ files: [] });
    await walked();
    expect(h.state().reading).toBe(0);
    expect(paths(h.state().files)).toEqual(['quick/y', 'slow/x']);
    expect(h.state().files.map((u) => u.index)).toEqual([0, 1]);
    expect(h.events('filesDropped')).toHaveLength(3);
  });

  it('abandons a walk with its attach, silently', async () => {
    const h = mount({ folders: true });
    h.drop(aFolder('p', [aFile('a')]));
    h.detach();
    expect(h.state().reading).toBe(0);
    h.attach();
    await walked();
    vi.advanceTimersByTime(100);
    expect(h.state()).toMatchObject({ reading: 0, files: [] });
    expect(h.emitted).toEqual([]);
    expect(announced() || null).toBeNull();
  });

  it('does not walk without `folders`, nor take anything while disabled', () => {
    const off = mount();
    off.drop(aFolder('p', [aFile('a')]));
    // As before: the browser's one empty file for the folder.
    expect(paths(off.state().files)).toEqual(['p']);
    expect(off.state().reading).toBe(0);
    off.dispose();
    const disabled = mount({ folders: true, disabled: true });
    disabled.drop(aFolder('p', [aFile('a')]));
    expect(disabled.state()).toMatchObject({ files: [], reading: 0 });
  });
});
