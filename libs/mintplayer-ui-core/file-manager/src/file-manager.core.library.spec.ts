/**
 * #479 (docs/prd/file-manager-libraries-479.md): the file manager core for
 * folder-organised libraries, driven through markup that mirrors
 * file-manager.view.vue as #479 extends it: the Folders button, linked cards
 * and name cells, tree items standing in for the treeview, the uploads panel
 * and the consumer's commands. Written before the code (plan M1): red until
 * the milestone named in each describe lands.
 *
 * The view's property names (`foldersToggle`, `uploadsPanel`, `nameLink`, …)
 * are the PRD's proposal; an implementation that renames one renames it here.
 *
 * The describes headed `#481` (docs/prd/file-manager-gaps-481.md) were written
 * the same way, before their code (plan M1), with the view names that PRD
 * proposes (`renameMessage`, `treeSize`, a crumb's `active`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TreeNode } from '@mintplayer/ui-core/tree';
import { applyBag, el, hostCore } from '../../_conformance/host-core';
import { DEFAULT_FILE_MANAGER_MESSAGES as M, type FileManagerColumn, type FileManagerCustomCommand, type FileSystemNode, type UploadEntry } from './file-manager';
import { fileManagerCore, type FileManagerInputs, type FileManagerTemplateView } from './file-manager.core';

const NODES: FileSystemNode[] = [
  { id: 'projects', parentId: null, name: 'Projects', type: 'folder', modifiedAt: '2026-11-01T08:00:00Z' },
  { id: 'gent', parentId: 'projects', name: 'Gent', type: 'folder', modifiedAt: '2026-12-08T14:05:00Z' },
  { id: 'archive', parentId: 'gent', name: 'Archive', type: 'folder', modifiedAt: '2026-02-01T08:00:00Z' },
  {
    id: 'shared',
    parentId: null,
    name: 'Shared',
    type: 'folder',
    modifiedAt: '2026-01-15T10:00:00Z',
    allowOperations: { rename: false, delete: false, cut: false, paste: false, newFolder: false, upload: false },
  },
  { id: 'imports', parentId: null, name: 'Imports', type: 'folder', modifiedAt: '2026-06-01T00:00:00Z' },
  { id: 'antwerpen', parentId: null, name: 'Antwerpen', type: 'file', size: 2048, modifiedAt: '2026-12-01T09:30:00Z', meta: { kind: 'Drawing', entities: 1200 } },
  { id: 'brugge', parentId: null, name: 'Brugge', type: 'file', size: 4096, modifiedAt: '2026-11-20T16:45:00Z', meta: { kind: 'Style drawing', entities: 80 } },
  { id: 'centrum', parentId: 'gent', name: 'Gent centrum', type: 'file', modifiedAt: '2026-12-08T14:05:00Z', meta: { kind: 'Drawing', entities: 5400 } },
  { id: 'starter', parentId: 'shared', name: 'Starter drawing', type: 'file', allowOperations: { rename: false, delete: false, cut: false } },
];
const node = (id: string) => NODES.find((n) => n.id === id)!;

const base = (o: Record<string, unknown> = {}): FileManagerInputs =>
  ({
    nodes: NODES,
    rootFolderId: null,
    currentFolderId: null,
    allowUpload: true,
    allowOperations: true,
    viewMode: 'icons',
    selectionMode: 'multiple',
    selectedIds: [],
    searchPlaceholder: null,
    uploads: [],
    pending: {},
    ...o,
  }) as FileManagerInputs;

type Bag = Parameters<typeof applyBag>[1];
const b = (bag: unknown) => bag as Bag;
const flat = (items: readonly TreeNode[]): TreeNode[] => items.flatMap((n) => [n, ...flat(n.children ?? [])]);

/** A glyph span: the resolver's SVG, else the emoji. */
function glyph(view: FileManagerTemplateView, icon: string | null, text: string): HTMLElement {
  const span = el('span', b(view.glyph));
  if (icon) span.innerHTML = icon;
  else span.textContent = text;
  return span;
}

/** Rows the datatable's virtual window has scrolled out (#481 D5, the `'scroll'` end of an edit). */
const outside = new Set<string>();

/**
 * The template's `<teleport to="body">` (#458 §4.4): the rename message (#481
 * D5) is rendered at the end of `<body>`, outside the host and every clipping box.
 */
function teleport(view: FileManagerTemplateView): void {
  document.querySelector('[data-spec-body-host]')?.remove();
  const message = view.renameMessage;
  if (message) document.body.append(el('div', b({ 'data-spec-body-host': '' }), el('div', b({ id: message.id }), message.text)));
}

/** file-manager.view.vue after #479, with plain rows and tree items standing in for the datatable and the treeview. */
function markup({ view }: { view: FileManagerTemplateView }, host: HTMLElement): Node[] {
  applyBag(host, b(view.root));
  teleport(view);
  // The href is bound on its own (`:href`), as the template does: the fronts' bag setters refuse URL attributes.
  const nameCell = (r: FileManagerTemplateView['rows'][number]) =>
    r.renameInput ? el('input', b(r.renameInput)) : r.nameLink ? el('a', b({ ...r.nameLink, href: r.href }), r.name) : el('span', b(view.rowName), r.name);
  const content = view.list
    ? el(
        'table',
        null,
        el(
          'tbody',
          null,
          ...view.rows.filter((r) => !outside.has(r.id)).map((r) =>
            el(
              'tr',
              b({ 'data-row-key': r.id, tabindex: 0 }),
              ...view.columns.map((c) =>
                el('td', b({ 'data-column': c.name }), c.name === 'name' ? el('span', b(r.cell), nameCell(r)) : el('span', b(view.cellText), r.texts[c.name] ?? '')),
              ),
            ),
          ),
        ),
      )
    : el('div', b(view.grid), ...view.rows.map((r) => (r.href ? el('a', b({ ...r.card, href: r.href }), el('span', b(view.cardName), r.name)) : el('button', b(r.card), el('span', b(view.cardName), r.name)))));
  const panel = view.uploadsPanel;
  // Folding the <details> hides the Dismiss finished button and the list with it.
  const uploads = panel
    ? el(
        'div',
        b(panel.region),
        el(
          'details',
          b(panel.details),
          el('summary', b(panel.summary), panel.summaryText),
          el('div', b(panel.actions), el('button', b(panel.dismissAll), panel.dismissAllLabel)),
          el(
            'ul',
            b(panel.list),
            ...panel.items.map((u) =>
              el(
                'li',
                b(u.item),
                el('span', null, u.name),
                u.cancel ? el('button', b(u.cancel)) : null,
                u.dismiss ? el('button', b(u.dismiss)) : null,
                el('span', null, u.phase ?? u.statusText),
              ),
            ),
          ),
        ),
      )
    : null;
  return [
    el('div', b(view.live), view.announcement),
    el('div', b(view.alert), view.alertText),
    el(
      'div',
      b(view.toolbar),
      ...view.actions.map((a) => el('button', b(a.bag), glyph(view, a.icon, a.glyph), a.label)),
      el('input', b(view.search)),
      el('div', b(view.viewToggle), el('button', b(view.listToggle)), el('button', b(view.iconsToggle))),
    ),
    // The composed breadcrumb (#481 D2): its nav, list and items stand in for mp-breadcrumb and mp-breadcrumb-item.
    el(
      'div',
      b(view.breadcrumb),
      el('button', b(view.foldersToggle), view.foldersLabel),
      el(
        'nav',
        b({ 'aria-label': view.breadcrumbLabel }),
        el('ol', b({ class: 'breadcrumb' }), ...view.crumbs.map((c) => el('li', b({ class: 'breadcrumb-item', 'aria-current': c.active ? 'page' : null }), el('button', b(c.bag), c.label)))),
      ),
    ),
    el('div', b(view.treePane), ...flat(view.tree.items).map((n) => el('div', b({ role: 'treeitem', 'data-node-id': n.id, tabindex: -1 }), n.label))),
    el('div', b(view.contentPane), el('div', b(view.contentBody), content), uploads, el('div', b(view.overlay), view.dropText)),
    view.menu
      ? el('ul', b(view.menu.list), ...view.menu.items.map((i) => el('li', b(i.li), i.button ? el('button', b(i.button), i.label) : null)))
      : null,
    view.dragGhost ? el('div', b(view.dragGhost), view.dragGhostText) : null,
  ].filter((n): n is HTMLElement => !!n);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  outside.clear();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Lets the core's `whenRendered` retries run: a jsdom frame is a 16 ms timer. */
const frames = (n = 2) =>
  new Promise<void>((resolve) => {
    const step = (left: number): unknown => (left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
    step(n);
  });

function mount(o: Record<string, unknown> = {}) {
  const h = hostCore(fileManagerCore, base(o), {
    models: ['currentFolderId', 'selectedIds', 'viewMode', 'uploads', 'pending', 'sortColumns', 'treeSize'],
    id: 'fm',
    markup,
  });
  h.attach();
  const q = <T extends Element = HTMLElement>(selector: string) => h.host.querySelector<T>(selector)!;
  const card = (id: string) => q(`.icon-card[data-node-id="${id}"]`);
  const treeItem = (id: string) => q(`[role="treeitem"][data-node-id="${id}"]`);
  const command = (name: string) => q<HTMLButtonElement>(`[role="toolbar"] [data-fm-command="${name}"]`);
  const click = (target: Element, init: MouseEventInit = {}) => target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
  const key = (target: Element, k: string, init: KeyboardEventInit = {}) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
  const view = () => h.props().view;
  const row = (id: string) => view().rows.find((r) => r.id === id)!;
  const order = () => view().rows.map((r) => r.id);
  /** Navigates like the consumer would, and renders. */
  const open = (folderId: string | null) => {
    h.setInputs({ currentFolderId: folderId });
    h.render();
  };
  const search = (text: string) => {
    const input = q<HTMLInputElement>('[data-fm-search]');
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return { ...h, q, card, treeItem, command, click, key, view, row, order, open, search };
}

const ops = (h: { events(name: 'operation'): unknown[] }) => h.events('operation');
const file = (name: string) => new File(['x'], name);

/** An HTML5 drag event carrying files, as the OS sends it. */
function drag(type: string, files: File[] = [], types = ['Files']): Event {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'dataTransfer', { value: { types, files, dropEffect: 'none' } });
  return ev;
}

const menuAt = (target: Element) => target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 6 }));

describe('M2, D1: Paste never goes into a source', () => {
  it('disables Paste in the cut folder and below it, and refuses Ctrl+V there with an announcement', async () => {
    const h = mount({ selectedIds: ['projects'] });
    h.key(h.card('projects'), 'x', { ctrlKey: true });
    expect(h.state().clipboard).toEqual({ mode: 'cut', ids: ['projects'] });
    for (const folder of ['projects', 'gent', 'archive']) {
      h.open(folder);
      expect(h.command('paste').disabled, folder).toBe(true);
      h.key(h.q('[data-fm-content]'), 'v', { ctrlKey: true });
      await settle();
      expect(h.state().alert, folder).toBe(M.cannotPasteIntoSource);
    }
    expect(ops(h)).toEqual([]);
    expect(h.state().clipboard).toEqual({ mode: 'cut', ids: ['projects'] });
  });

  it('refuses a copy into itself too, and pastes into a folder outside the sources', async () => {
    const h = mount({ selectedIds: ['projects'] });
    h.key(h.card('projects'), 'c', { ctrlKey: true });
    h.open('gent');
    expect(h.command('paste').disabled).toBe(true);
    h.open('imports');
    expect(h.command('paste').disabled).toBe(false);
    h.click(h.command('paste'));
    await settle();
    expect(ops(h)).toEqual([{ kind: 'paste', mode: 'copy', sourceIds: ['projects'], targetFolderId: 'imports', conflicts: {} }]);
  });

  it("disables the context menu's Paste the same way", () => {
    const h = mount({ selectedIds: ['projects'] });
    h.key(h.card('projects'), 'x', { ctrlKey: true });
    h.open('gent');
    menuAt(h.card('centrum'));
    h.render();
    expect(h.q<HTMLButtonElement>('.context-menu [data-fm-command="paste"]').disabled).toBe(true);
  });
});

describe("M2, D2: the open folder's own flags", () => {
  it('disables Paste, New folder and Upload inside a folder that refuses them, and their keys do nothing', async () => {
    const dialogResolver = vi.fn(async () => 'New');
    const h = mount({ selectedIds: ['antwerpen'], dialogResolver });
    h.key(h.card('antwerpen'), 'c', { ctrlKey: true });
    h.open('shared');
    expect([h.command('paste').disabled, h.command('newFolder').disabled, h.command('upload').disabled]).toEqual([true, true, true]);
    h.key(h.q('[data-fm-content]'), 'v', { ctrlKey: true });
    h.key(h.q('[data-fm-content]'), 'N', { ctrlKey: true, shiftKey: true });
    await settle();
    expect(dialogResolver).not.toHaveBeenCalled();
    expect(ops(h)).toEqual([]);
  });

  it('opens no file picker there', () => {
    const h = mount({ currentFolderId: 'shared' });
    h.click(h.command('upload'));
    expect(document.body.querySelector('input[type=file]')).toBeNull();
  });

  it('refuses an OS drop into that folder', async () => {
    const h = mount({ currentFolderId: 'shared' });
    const pane = h.q('[data-fm-content]');
    const enter = drag('dragenter');
    pane.dispatchEvent(enter);
    const over = drag('dragover');
    pane.dispatchEvent(over);
    expect([enter.defaultPrevented, over.defaultPrevented, h.state().dropActive]).toEqual([false, false, false]);
    pane.dispatchEvent(drag('drop', [file('Leuven.dwg')]));
    await settle();
    expect(h.events('uploadRequest')).toEqual([]);
  });

  it('keeps every command at the root and in a folder without flags', () => {
    const h = mount({ selectedIds: ['antwerpen'] });
    h.key(h.card('antwerpen'), 'c', { ctrlKey: true });
    h.render();
    const states = () => [h.command('paste').disabled, h.command('newFolder').disabled, h.command('upload').disabled];
    expect(states()).toEqual([false, false, false]);
    h.open('projects');
    expect(states()).toEqual([false, false, false]);
  });
});

describe('M2, D3: folders first', () => {
  it('keeps the folders first when the list is sorted', () => {
    const h = mount({ viewMode: 'list' });
    h.view().sort.set([{ property: 'modifiedAt', direction: 'descending' }]);
    expect(h.order()).toEqual(['projects', 'imports', 'shared', 'antwerpen', 'brugge']);
    h.view().sort.set([{ property: 'modifiedAt', direction: 'ascending' }]);
    expect(h.order()).toEqual(['shared', 'imports', 'projects', 'brugge', 'antwerpen']);
  });
});

describe('M2, D4: the locale and the zone', () => {
  it('formats the list in the locale and zone it is given', () => {
    const h = mount({ viewMode: 'list', locale: 'nl-BE', timeZone: 'Europe/Brussels' });
    const expected = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' }).format(new Date('2026-12-01T09:30:00Z'));
    expect(h.row('antwerpen').texts['modifiedAt']).toBe(expected);
    expect(h.row('antwerpen').texts['size']).toBe('2,0 kB');
    h.setInputs({ locale: 'en' });
    expect(h.row('antwerpen').texts['size']).toBe('2.0 kB');
  });
});

describe('M2, D5: name clashes', () => {
  const stem = (f: File) => f.name.replace(/\.[^.]+$/, '');

  it('finds an upload clash by the name the consumer derives from the file', async () => {
    const conflictResolver = vi.fn(async () => ({ action: 'skip' as const }));
    const h = mount({ conflictResolver, uploadNameOf: stem });
    h.q('[data-fm-content]').dispatchEvent(drag('drop', [file('Antwerpen.dwg'), file('Leuven.dwg')]));
    await settle();
    expect(conflictResolver).toHaveBeenCalledTimes(1);
    expect(conflictResolver).toHaveBeenCalledWith({ existingNode: node('antwerpen'), incomingName: 'Antwerpen', mode: 'upload' });
    const [request] = h.events('uploadRequest');
    expect(request.files.map((f) => f.name)).toEqual(['Leuven.dwg']);
    expect(request.uploads.map((u) => u.name)).toEqual(['Leuven']);
  });

  it('refuses a rename to a name a sibling has, and keeps the editor open (M0 Q3)', () => {
    const h = mount({ viewMode: 'list', selectedIds: ['antwerpen'], nameComparison: 'case-insensitive' });
    h.key(h.q('tr[data-row-key="antwerpen"]'), 'F2');
    h.render();
    const input = h.q<HTMLInputElement>('.rename-input');
    input.value = 'brugge';
    h.key(input, 'Enter');
    expect(ops(h)).toEqual([]);
    expect(h.state().renameTarget).toBe('antwerpen');
    // #481 D5: the editor says why (its description); nothing is announced on top.
    expect(h.view().renameMessage?.text).toBe(M.nameTaken('brugge'));
    expect(h.state().alert).toBe('');
    // Its own name, in another case, is a rename, not a clash.
    input.value = 'ANTWERPEN';
    h.key(input, 'Enter');
    expect(ops(h)).toEqual([{ kind: 'rename', nodeId: 'antwerpen', previousName: 'Antwerpen', newName: 'ANTWERPEN' }]);
  });

  it('refuses a new folder named like a sibling, and asks again with that name and the reason (M0 Q3, #481 D4)', async () => {
    const dialogResolver = vi.fn().mockResolvedValueOnce('imports').mockResolvedValueOnce(null);
    const h = mount({ dialogResolver, nameComparison: 'case-insensitive' });
    h.click(h.command('newFolder'));
    await settle();
    expect(ops(h)).toEqual([]);
    expect(dialogResolver).toHaveBeenCalledTimes(2);
    expect(dialogResolver.mock.calls[0][0]).not.toHaveProperty('error');
    expect(dialogResolver.mock.calls[1][0]).toEqual({
      kind: 'prompt',
      intent: 'new-folder',
      label: M.folderNamePrompt,
      defaultValue: 'imports',
      error: M.nameTaken('imports'),
    });
    // One message, one channel: the dialog reads its own text.
    expect(h.state().alert).toBe('');
  });

  it('without a resolver, the browser prompt shows the reason above the label (#481 D4)', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValueOnce('Imports').mockReturnValueOnce(null);
    const h = mount();
    h.click(h.command('newFolder'));
    await settle();
    expect(prompt.mock.calls[0]).toEqual([M.folderNamePrompt, M.defaultNewFolderName]);
    expect(prompt.mock.calls[1]).toEqual([`${M.nameTaken('Imports')}\n\n${M.folderNamePrompt}`, 'Imports']);
    expect(h.state().alert).toBe('');
  });

  it('compares without case on request, for pastes and uploads', async () => {
    const conflictResolver = vi.fn(async () => ({ action: 'replace' as const }));
    const nodes = [...NODES, { id: 'lower', parentId: 'imports', name: 'antwerpen', type: 'file' as const }];
    const h = mount({ nodes, conflictResolver, nameComparison: 'case-insensitive', currentFolderId: 'imports', selectedIds: ['lower'] });
    h.key(h.card('lower'), 'c', { ctrlKey: true });
    h.open(null);
    h.key(h.q('[data-fm-content]'), 'v', { ctrlKey: true });
    await settle();
    expect(conflictResolver).toHaveBeenCalledWith({ existingNode: node('antwerpen'), incomingName: 'antwerpen', mode: 'paste' });
    expect(ops(h).at(-1)).toMatchObject({ conflicts: { lower: { action: 'replace' } } });
    h.q('[data-fm-content]').dispatchEvent(drag('drop', [file('BRUGGE')]));
    await settle();
    expect(conflictResolver).toHaveBeenLastCalledWith({ existingNode: node('brugge'), incomingName: 'BRUGGE', mode: 'upload' });
  });

  describe('namesClash: folder names unique, file names free (PR #480 review, option b)', () => {
    const namesClash = (a: { type: string }, b: FileSystemNode) => a.type === 'folder' && b.type === 'folder';

    it('renames a file to another file’s name', () => {
      const h = mount({ viewMode: 'list', selectedIds: ['antwerpen'], namesClash });
      h.key(h.q('tr[data-row-key="antwerpen"]'), 'F2');
      h.render();
      const input = h.q<HTMLInputElement>('.rename-input');
      input.value = 'Brugge';
      h.key(input, 'Enter');
      expect(ops(h)).toEqual([{ kind: 'rename', nodeId: 'antwerpen', previousName: 'Antwerpen', newName: 'Brugge' }]);
      expect(h.state().alert).toBe('');
    });

    it('makes a folder named like a file, and still refuses one named like a folder', async () => {
      const dialogResolver = vi.fn().mockResolvedValueOnce('Antwerpen').mockResolvedValueOnce('Imports').mockResolvedValueOnce(null);
      const h = mount({ dialogResolver, namesClash });
      h.click(h.command('newFolder'));
      await settle();
      expect(ops(h)).toEqual([{ kind: 'new-folder', parentId: null, name: 'Antwerpen' }]);
      h.click(h.command('newFolder'));
      await settle();
      expect(ops(h)).toHaveLength(1);
      // #481 D4: the prompt asks again with the reason, and nothing is announced.
      expect(dialogResolver).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'prompt', intent: 'new-folder', error: M.nameTaken('Imports') }));
      expect(h.state().alert).toBe('');
    });

    it('asks no conflict question for an upload or a paste named like a file', async () => {
      const conflictResolver = vi.fn(async () => ({ action: 'skip' as const }));
      const nodes = [...NODES, { id: 'copy', parentId: 'imports', name: 'Antwerpen', type: 'file' as const }];
      const stem = (f: File) => f.name.replace(/\.[^.]+$/, '');
      const h = mount({ nodes, conflictResolver, namesClash, uploadNameOf: stem, currentFolderId: 'imports', selectedIds: ['copy'] });
      h.q('[data-fm-content]').dispatchEvent(drag('drop', [file('Antwerpen.dwg')]));
      await settle();
      expect(h.events('uploadRequest').map((r) => r.uploads.map((u) => u.name))).toEqual([['Antwerpen']]);
      h.key(h.card('copy'), 'c', { ctrlKey: true });
      h.open(null);
      h.key(h.q('[data-fm-content]'), 'v', { ctrlKey: true });
      await settle();
      expect(conflictResolver).not.toHaveBeenCalled();
      expect(ops(h)).toEqual([{ kind: 'paste', mode: 'copy', sourceIds: ['copy'], targetFolderId: null, conflicts: {} }]);
    });
  });

  it('compares exactly by default', async () => {
    const conflictResolver = vi.fn(async () => ({ action: 'replace' as const }));
    const nodes = [...NODES, { id: 'lower', parentId: 'imports', name: 'antwerpen', type: 'file' as const }];
    const h = mount({ nodes, conflictResolver, currentFolderId: 'imports', selectedIds: ['lower'] });
    h.key(h.card('lower'), 'c', { ctrlKey: true });
    h.open(null);
    h.key(h.q('[data-fm-content]'), 'v', { ctrlKey: true });
    await settle();
    expect(conflictResolver).not.toHaveBeenCalled();
    expect(ops(h)).toEqual([{ kind: 'paste', mode: 'copy', sourceIds: ['lower'], targetFolderId: null, conflicts: {} }]);
  });
});

describe('M3, D6: columns', () => {
  const columns: FileManagerColumn[] = ['name', { name: 'kind', label: 'Kind' }, { name: 'entities', label: 'Entities' }, 'modifiedAt'];
  const files = (h: ReturnType<typeof mount>) => h.order().filter((id) => node(id).type === 'file');

  it('shows the given columns, column objects reading node.meta', () => {
    const h = mount({ viewMode: 'list', columns });
    expect(h.view().columns.map((c) => c.name)).toEqual(['name', 'kind', 'entities', 'modifiedAt']);
    expect(h.row('antwerpen').texts['kind']).toBe('Drawing');
    expect(h.row('antwerpen').texts['entities']).toBe('1,200');
    expect(h.row('projects').texts['kind']).toBe('—');
    expect(h.q('tr[data-row-key="brugge"] [data-column="kind"]').textContent).toBe('Style drawing');
  });

  it("sorts by a column object's value, numbers numerically", () => {
    const h = mount({ viewMode: 'list', columns });
    h.view().sort.set([{ property: 'entities', direction: 'ascending' }]);
    expect(files(h)).toEqual(['brugge', 'antwerpen']);
    h.view().sort.set([{ property: 'entities', direction: 'descending' }]);
    expect(files(h)).toEqual(['antwerpen', 'brugge']);
  });

  it("uses a column's own value and format, with the locale", () => {
    const length: FileManagerColumn = { name: 'length', label: 'Length', value: (n) => n.name.length, format: (n, locale) => `${n.name.length} (${locale})` };
    const h = mount({ viewMode: 'list', columns: ['name', length], locale: 'nl' });
    expect(h.row('brugge').texts['length']).toBe('6 (nl)');
  });
});

describe('M3, D7: a two-way sort', () => {
  const files = (h: ReturnType<typeof mount>) => h.order().filter((id) => node(id).type === 'file');

  it("starts from the sortColumns input and writes the header's changes back", () => {
    const start = [{ property: 'modifiedAt', direction: 'ascending' as const }];
    const h = mount({ viewMode: 'list', sortColumns: start });
    expect(h.view().sort.value).toEqual(start);
    expect(files(h)).toEqual(['brugge', 'antwerpen']);
    h.view().sort.set([{ property: 'name', direction: 'descending' }]);
    expect(h.changes('sortColumns' as never)).toEqual([[{ property: 'name', direction: 'descending' }]]);
    expect(files(h)).toEqual(['brugge', 'antwerpen']);
    h.view().sort.set([{ property: 'name', direction: 'ascending' }]);
    expect(files(h)).toEqual(['antwerpen', 'brugge']);
  });

  it('follows a new value from the consumer', () => {
    const h = mount({ viewMode: 'list' });
    h.setInputs({ sortColumns: [{ property: 'size', direction: 'descending' }] } as never);
    expect(files(h)).toEqual(['brugge', 'antwerpen']);
  });
});

describe('M4, D13: command icons', () => {
  const svg = (key: string) => `<svg data-icon="${key}"></svg>`;
  const iconResolver = (key: string) => (key.startsWith('command:') || key.startsWith('view:') ? svg(key) : undefined);

  it('resolves the toolbar, menu and view-toggle glyphs through iconResolver', () => {
    const h = mount({ iconResolver, selectedIds: ['antwerpen'] });
    expect(h.view().actions.map((a) => a.icon)).toEqual(h.view().actions.map((a) => svg(`command:${a.key}`)));
    expect(h.command('newFolder').querySelector('svg')?.getAttribute('data-icon')).toBe('command:newFolder');
    menuAt(h.card('antwerpen'));
    const items = h.view().menu!.items.filter((i) => i.button);
    expect(items.map((i) => i.icon)).toEqual(items.map((i) => svg(`command:${i.key}`)));
    expect([h.view().listIcon, h.view().gridIcon]).toEqual([svg('view:list'), svg('view:icons')]);
  });

  it('keeps the emoji when the resolver has no icon', () => {
    const h = mount({ iconResolver: () => undefined });
    const newFolder = h.view().actions.find((a) => a.key === 'newFolder')!;
    expect([newFolder.icon, newFolder.glyph]).toEqual([null, '📁']);
    expect(h.command('newFolder').textContent).toContain('📁');
  });

  it('asks for command keys without a node', () => {
    const iconResolver = vi.fn((_key: string, _node?: FileSystemNode) => undefined);
    mount({ iconResolver });
    expect(iconResolver.mock.calls.some(([key, n]) => key === 'command:newFolder' && n === undefined)).toBe(true);
  });
});

describe("M4, D14: the consumer's commands", () => {
  const commands: FileManagerCustomCommand[] = [
    { key: 'open-in-new-tab', label: 'Open in a new tab', enabled: (s) => s.length === 1 && s[0].type === 'file' },
    { key: 'export-dxf', label: 'Export DXF', iconKey: 'export', placement: 'both', enabled: (s) => s.length > 0 && s.every((n) => n.type === 'file') },
    { key: 'refresh', label: 'Refresh', placement: 'toolbar' },
  ];
  const toolbar = (h: ReturnType<typeof mount>, key: string) => h.host.querySelector<HTMLButtonElement>(`[role="toolbar"] [data-fm-custom="${key}"]`);
  const inMenu = (h: ReturnType<typeof mount>, key: string) => h.host.querySelector<HTMLButtonElement>(`.context-menu [data-fm-custom="${key}"]`);

  it('places each command on the toolbar, in the menu, or both', () => {
    const h = mount({ commands, selectedIds: ['antwerpen'] });
    expect([toolbar(h, 'open-in-new-tab'), !!toolbar(h, 'export-dxf'), !!toolbar(h, 'refresh')]).toEqual([null, true, true]);
    menuAt(h.card('antwerpen'));
    h.render();
    expect([!!inMenu(h, 'open-in-new-tab'), !!inMenu(h, 'export-dxf'), inMenu(h, 'refresh')]).toEqual([true, true, null]);
    expect(inMenu(h, 'open-in-new-tab')!.getAttribute('role')).toBe('menuitem');
  });

  it('enables a command from its selection test, always without one', () => {
    const h = mount({ commands });
    expect([toolbar(h, 'export-dxf')!.disabled, toolbar(h, 'refresh')!.disabled]).toEqual([true, false]);
    h.click(h.card('projects'));
    h.render();
    expect(toolbar(h, 'export-dxf')!.disabled).toBe(true);
    h.click(h.card('antwerpen'));
    h.render();
    expect(toolbar(h, 'export-dxf')!.disabled).toBe(false);
  });

  it('emits command with the selected nodes and the open folder, and closes the menu', () => {
    const h = mount({ commands, selectedIds: ['antwerpen', 'brugge'] });
    h.click(toolbar(h, 'export-dxf')!);
    expect(h.events('command' as never)).toEqual([{ key: 'export-dxf', nodes: [node('antwerpen'), node('brugge')], folderId: null }]);
    h.setInputs({ selectedIds: ['antwerpen'] });
    menuAt(h.card('antwerpen'));
    h.render();
    h.click(inMenu(h, 'open-in-new-tab')!);
    expect(h.events('command' as never).at(-1)).toEqual({ key: 'open-in-new-tab', nodes: [node('antwerpen')], folderId: null });
    expect(h.state().contextMenu).toBeNull();
  });

  it("resolves a command's iconKey through iconResolver", () => {
    const h = mount({ commands, iconResolver: (key: string) => (key === 'export' ? '<svg data-icon="export"></svg>' : undefined) });
    expect(h.view().actions.find((a) => a.key === 'custom:export-dxf')!.icon).toBe('<svg data-icon="export"></svg>');
    expect(h.view().actions.find((a) => a.key === 'custom:refresh')!.icon).toBeNull();
  });
});

describe('M4, D15: files as links', () => {
  const hrefFor = (n: FileSystemNode) => (n.type === 'file' ? `/drawings/${n.id}` : null);

  it('gives a linked node an href on its card and in its name cell', () => {
    const h = mount({ hrefFor });
    expect(h.row('antwerpen').href).toBe('/drawings/antwerpen');
    // draggable="false": a link's native drag would cancel the pointer drag of D12.
    expect(h.row('antwerpen').card).toMatchObject({ role: 'option', class: 'icon-card', draggable: 'false' });
    expect(h.row('antwerpen').card['type']).toBeUndefined();
    // The template binds the href on its own: the fronts' bag setters refuse URL attributes.
    expect(h.row('antwerpen').card['href']).toBeUndefined();
    // tabindex -1 (S6): the row stays the grid's one tab stop.
    expect(h.row('antwerpen').nameLink).toMatchObject({ draggable: 'false', tabindex: '-1' });
    expect([h.row('projects').href, h.row('projects').nameLink]).toEqual([null, null]);
    expect(h.row('projects').card).toMatchObject({ type: 'button' });
    expect(h.card('antwerpen').tagName).toBe('A');
    expect(h.card('antwerpen').getAttribute('href')).toBe('/drawings/antwerpen');
  });

  it('selects on a click without following the link, a ctrl click included', () => {
    const h = mount({ hrefFor });
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    h.card('antwerpen').dispatchEvent(plain);
    const ctrl = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    h.card('brugge').dispatchEvent(ctrl);
    expect([plain.defaultPrevented, ctrl.defaultPrevented]).toEqual([true, true]);
    expect(h.state().selectedIds).toEqual(['antwerpen', 'brugge']);
  });

  it('leaves a middle click to the browser', () => {
    const h = mount({ hrefFor });
    const middle = new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 });
    h.card('antwerpen').dispatchEvent(middle);
    expect(middle.defaultPrevented).toBe(false);
  });

  it('keeps a click on the name link in the list from navigating', () => {
    const h = mount({ hrefFor, viewMode: 'list' });
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    h.q('tr[data-row-key="antwerpen"] a').dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);
  });

  it('opens a linked file on double click and Enter, as before', () => {
    const h = mount({ hrefFor });
    h.card('antwerpen').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    h.key(h.card('brugge'), 'Enter');
    expect(h.events('nodeOpen')).toEqual([{ node: node('antwerpen') }, { node: node('brugge') }]);
  });
});

describe('M4, D16: the nodes in the delete confirmation', () => {
  it('hands deleteConfirm the nodes, and the dialog their ids and the intent', async () => {
    const deleteConfirm = vi.fn((nodes: readonly FileSystemNode[]) => `Delete ${nodes.map((n) => n.name).join(', ')}?`);
    const dialogResolver = vi.fn(async () => true);
    const h = mount({ selectedIds: ['projects', 'antwerpen'], dialogResolver, messages: { deleteConfirm } });
    h.key(h.card('projects'), 'Delete');
    await settle();
    expect(deleteConfirm).toHaveBeenCalledWith([node('projects'), node('antwerpen')]);
    expect(dialogResolver).toHaveBeenCalledWith({ kind: 'confirm', intent: 'delete', message: 'Delete Projects, Antwerpen?', nodeIds: ['projects', 'antwerpen'] });
    expect(ops(h)).toEqual([{ kind: 'delete', nodeIds: ['projects', 'antwerpen'] }]);
  });

  it('names a single node in the browser confirm', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const h = mount({ selectedIds: ['antwerpen'] });
    h.key(h.card('antwerpen'), 'Delete');
    await settle();
    expect(confirm).toHaveBeenCalledWith('Delete "Antwerpen"?');
  });

  it("marks the new folder prompt with its intent", async () => {
    const dialogResolver = vi.fn(async () => null);
    const h = mount({ dialogResolver });
    h.click(h.command('newFolder'));
    await settle();
    expect(dialogResolver).toHaveBeenCalledWith({ kind: 'prompt', intent: 'new-folder', label: M.folderNamePrompt, defaultValue: M.defaultNewFolderName });
  });
});

describe('M5, D9: accept', () => {
  it('uploads the accepted files of a drop and reports each refused one', async () => {
    const h = mount({ accept: '.dwg,.dxf' });
    h.q('[data-fm-content]').dispatchEvent(drag('drop', [file('Leuven.dwg'), file('notes.txt'), file('Mons.DXF')]));
    await settle();
    expect(h.events('uploadRequest').map((r) => r.files.map((f) => f.name))).toEqual([['Leuven.dwg', 'Mons.DXF']]);
    expect(h.events('errorReported')).toEqual([{ kind: 'rejected', fileName: 'notes.txt', message: M.rejectedFile('notes.txt') }]);
    expect(h.state().alert).toBe(M.rejectedFile('notes.txt'));
  });

  it('sends no request when every file is refused', async () => {
    const h = mount({ accept: '.dwg' });
    h.q('[data-fm-content]').dispatchEvent(drag('drop', [file('notes.txt')]));
    await settle();
    expect(h.events('uploadRequest')).toEqual([]);
    expect(h.events('errorReported')).toHaveLength(1);
  });

  it('hands accept to the file picker', () => {
    const h = mount({ accept: '.dwg,.dxf' });
    h.click(h.command('upload'));
    expect(document.body.querySelector<HTMLInputElement>('input[type=file]')!.accept).toBe('.dwg,.dxf');
  });
});

describe('M5, D10: the uploads panel', () => {
  const entry = (id: string, status: UploadEntry['status'], o: Partial<UploadEntry> = {}): UploadEntry => ({
    id,
    file: file(`${id}.dwg`),
    name: id,
    targetFolderId: null,
    progress: 0,
    status,
    ...o,
  });

  it('renders no panel without uploads', () => {
    expect(mount().view().uploadsPanel).toBeNull();
  });

  it('lists each upload by its name, with progress, status and phase', () => {
    const h = mount({
      uploads: [entry('Leuven', 'uploading', { progress: 40, phase: 'Converting…' }), entry('Mons', 'done', { progress: 100 }), entry('Gent', 'error', { error: 'Too big' })],
    });
    const panel = h.view().uploadsPanel!;
    expect(panel.region).toMatchObject({ role: 'region', 'aria-label': M.uploads });
    expect(panel.items.map((i) => [i.name, i.progress, i.statusText, i.phase])).toEqual([
      ['Leuven', 40, M.uploadUploading, 'Converting…'],
      ['Mons', 100, M.uploadDone, null],
      ['Gent', 0, M.uploadFailed, null],
    ]);
    expect(panel.items.map((i) => [!!i.cancel, !!i.dismiss])).toEqual([
      [true, false],
      [false, true],
      [false, true],
    ]);
    expect(panel.items[0].cancel).toMatchObject({ type: 'button', 'aria-label': M.cancelUpload('Leuven') });
    expect(panel.items[1].dismiss).toMatchObject({ type: 'button', 'aria-label': M.dismissUpload('Mons') });
  });

  it('cancels an upload: emits uploadCancel, marks it cancelled, announces it and ignores later progress', () => {
    const h = mount({ uploads: [entry('u1', 'uploading', { progress: 10 })] });
    h.click(h.q('[data-fm-upload-cancel="u1"]'));
    expect(h.events('uploadCancel' as never)).toEqual([{ id: 'u1', upload: expect.objectContaining({ id: 'u1' }) }]);
    expect(h.changes('uploads').at(-1)![0].status).toBe('cancelled');
    expect(h.state().announcement).toBe(M.announceUploadCancelled('u1'));
    h.call('reportUploadProgress', 'u1', { progress: 50, status: 'uploading' });
    expect(h.state().uploads[0]).toMatchObject({ status: 'cancelled', progress: 10 });
    expect(h.view().uploadsPanel!.items[0]).toMatchObject({ statusText: M.uploadCancelled, cancel: null });
  });

  it('dismisses a finished upload', () => {
    const h = mount({ uploads: [entry('u1', 'done', { progress: 100 }), entry('u2', 'pending')] });
    h.click(h.q('[data-fm-upload-dismiss="u1"]'));
    expect(h.changes('uploads').at(-1)!.map((u) => u.id)).toEqual(['u2']);
  });

  it('heads the panel with a count the user can fold, and clears every finished entry at once (M0 Q8)', () => {
    const h = mount({ uploads: [entry('u1', 'done', { progress: 100 }), entry('u2', 'uploading', { progress: 40 }), entry('u3', 'error'), entry('u4', 'cancelled')] });
    const panel = h.view().uploadsPanel!;
    // Finished: done, failed and cancelled. A native <details open>, so folding needs no core state.
    expect(panel.details).toMatchObject({ open: true });
    expect(panel.summaryText).toBe(M.uploadsSummary(3, 4));
    expect(M.uploadsSummary(3, 4)).toContain('3 of 4');
    expect(panel.dismissAll).toMatchObject({ type: 'button', 'data-fm-uploads-dismiss-all': '', disabled: false });
    expect(panel.dismissAllLabel).toBe(M.dismissFinished);
    h.click(h.q('[data-fm-uploads-dismiss-all]'));
    expect(h.changes('uploads').at(-1)!.map((u) => u.id)).toEqual(['u2']);
    h.render();
    expect(h.view().uploadsPanel!.dismissAll).toMatchObject({ disabled: true });
  });

  it('moves an upload with an update object, its phase included, and announces the outcome by name', () => {
    const h = mount({ uploads: [entry('u1', 'pending')] });
    h.call('reportUploadProgress', 'u1', { progress: 100, phase: 'Converting…' });
    expect(h.state().uploads[0]).toMatchObject({ progress: 100, phase: 'Converting…', status: 'pending' });
    h.call('reportUploadProgress', 'u1', { status: 'done' });
    expect(h.state().uploads[0]).toMatchObject({ progress: 100, status: 'done' });
    expect(h.state().announcement).toBe(M.announceUploadDone('u1'));
  });
});

describe('M5, D11: drop onto a folder', () => {
  const target = async (h: ReturnType<typeof mount>, onto: Element) => {
    onto.dispatchEvent(drag('drop', [file('Leuven.dwg')]));
    await settle();
    return h.events('uploadRequest').map((r) => r.targetFolderId);
  };

  it('uploads into the folder card, tree item or folder row the files were dropped on', async () => {
    const h = mount();
    expect(await target(h, h.card('projects'))).toEqual(['projects']);
    expect(await target(h, h.treeItem('gent'))).toEqual(['projects', 'gent']);
    h.setInputs({ viewMode: 'list' });
    h.render();
    expect(await target(h, h.q('tr[data-row-key="imports"]'))).toEqual(['projects', 'gent', 'imports']);
  });

  it('uploads a drop on the empty content, or on a file, into the open folder', async () => {
    const h = mount({ currentFolderId: 'projects' });
    expect(await target(h, h.q('[data-fm-content]'))).toEqual(['projects']);
    h.open(null);
    expect(await target(h, h.card('antwerpen'))).toEqual(['projects', null]);
  });

  it('marks the folder under the files, a tree item included, until they leave', () => {
    const h = mount();
    h.card('projects').dispatchEvent(drag('dragenter'));
    h.card('projects').dispatchEvent(drag('dragover'));
    h.render();
    expect([h.card('projects').dataset['dropTarget'], h.card('antwerpen').dataset['dropTarget']]).toEqual(['true', undefined]);
    h.treeItem('gent').dispatchEvent(drag('dragover'));
    expect(h.treeItem('gent').getAttribute('data-drop-target')).toBe('true');
    h.treeItem('gent').dispatchEvent(drag('drop', [file('Leuven.dwg')]));
    expect(h.treeItem('gent').hasAttribute('data-drop-target')).toBe(false);
  });

  it('refuses a drop on a folder that refuses uploads, as a card and as a tree item', async () => {
    const h = mount();
    const over = drag('dragover');
    h.card('shared').dispatchEvent(over);
    expect(over.defaultPrevented).toBe(false);
    expect(await target(h, h.card('shared'))).toEqual([]);
    expect(await target(h, h.treeItem('shared'))).toEqual([]);
  });
});

describe('M6, D8: the Folders drawer', () => {
  it('renders a closed Folders button that controls the tree pane', () => {
    const h = mount();
    const button = h.q('[data-fm-folders]');
    const pane = h.q('.tree-pane');
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(pane.id).not.toBe('');
    expect(button.getAttribute('aria-controls')).toBe(pane.id);
    expect(button.textContent).toBe(M.folders);
  });

  it('stays disabled until the component is live', () => {
    const h = hostCore(fileManagerCore, base(), { id: 'fm' });
    expect(h.props().view.foldersToggle['disabled']).toBe(true);
  });

  it('opens and closes on its button', () => {
    const h = mount();
    h.click(h.q('[data-fm-folders]'));
    expect(h.view().foldersToggle['aria-expanded']).toBe('true');
    h.render();
    h.click(h.q('[data-fm-folders]'));
    expect(h.view().foldersToggle['aria-expanded']).toBe('false');
  });

  it('moves focus into the tree when it opens, so closing it can bring focus back (WebKit)', () => {
    const h = mount();
    h.click(h.q('[data-fm-folders]'));
    expect(document.activeElement?.closest('.tree-pane')).toBe(h.q('.tree-pane'));
    expect(document.activeElement?.getAttribute('role')).toBe('treeitem');
  });

  it('closes when a folder is chosen in the tree, which opens that folder', () => {
    const h = mount();
    h.click(h.q('[data-fm-folders]'));
    h.view().onTreeSelect({ node: { id: 'gent' } } as never);
    expect(h.state().currentFolderId).toBe('gent');
    expect(h.view().foldersToggle['aria-expanded']).toBe('false');
  });

  it('makes the tree pane the drawer itself: an auto popover the button opens from script (S1)', () => {
    const h = mount();
    expect(h.q('.tree-pane').getAttribute('popover')).toBe('auto');
    // No popovertarget: the button is disabled until live, and the core's click would toggle it a second time.
    expect(h.q('[data-fm-folders]').hasAttribute('popovertarget')).toBe(false);
  });

  it('follows the drawer when it closes by itself, and gives focus back to the button (S1)', () => {
    const h = mount();
    h.click(h.q('[data-fm-folders]'));
    h.render();
    h.q('.tree-pane [role="treeitem"]').focus();
    // Escape and light dismiss close an auto popover natively: the core hears its toggle event.
    const toggle = new Event('toggle');
    Object.defineProperty(toggle, 'newState', { value: 'closed' });
    h.q('.tree-pane').dispatchEvent(toggle);
    // No re-render here: the mirror rebuilds every node, and a front keeps the button the core focused.
    expect(h.view().foldersToggle['aria-expanded']).toBe('false');
    // WebKit restores focus to nothing (a click does not focus a button there): the core does it.
    expect(document.activeElement).toBe(h.q('[data-fm-folders]'));
  });
});

describe('M7, D12: drag to move', () => {
  const pointer = (type: string, x: number, o: { pointerType?: string; button?: number } = {}) => {
    const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: x, button: o.button ?? 0 });
    Object.defineProperty(ev, 'pointerId', { value: 1 });
    Object.defineProperty(ev, 'pointerType', { value: o.pointerType ?? 'mouse' });
    return ev;
  };

  /** jsdom lays nothing out: the element under the pointer is whatever the spec says. */
  let under: Element | null = null;
  beforeEach(() => {
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => under });
  });
  afterEach(() => {
    delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
    under = null;
    // The touch-hold specs fake the clock: never leak it into the next spec when one fails early.
    vi.useRealTimers();
  });

  const dragTo = (from: Element, to: Element | null, o: { pointerType?: string; button?: number } = {}) => {
    from.dispatchEvent(pointer('pointerdown', 10, o));
    under = to;
    from.dispatchEvent(pointer('pointermove', 30, o));
    from.dispatchEvent(pointer('pointermove', 60, o));
    from.dispatchEvent(pointer('pointerup', 60, o));
  };

  it('moves a dragged card onto a folder card with a cut paste, leaving the clipboard alone', async () => {
    const h = mount();
    dragTo(h.card('antwerpen'), h.card('projects'));
    await settle();
    expect(ops(h)).toEqual([{ kind: 'paste', mode: 'cut', sourceIds: ['antwerpen'], targetFolderId: 'projects', conflicts: {} }]);
    expect(h.state().clipboard).toBeNull();
  });

  it('moves the whole selection when a selected node is dragged, and only the node when it is not', async () => {
    const h = mount({ selectedIds: ['antwerpen', 'brugge'] });
    dragTo(h.card('brugge'), h.treeItem('gent'));
    await settle();
    h.setInputs({ selectedIds: ['brugge'] });
    h.render();
    dragTo(h.card('antwerpen'), h.treeItem('imports'));
    await settle();
    expect(ops(h)).toEqual([
      { kind: 'paste', mode: 'cut', sourceIds: ['antwerpen', 'brugge'], targetFolderId: 'gent', conflicts: {} },
      { kind: 'paste', mode: 'cut', sourceIds: ['antwerpen'], targetFolderId: 'imports', conflicts: {} },
    ]);
  });

  it('drops onto a breadcrumb crumb and onto a folder row', async () => {
    const h = mount({ currentFolderId: 'gent', viewMode: 'list' });
    dragTo(h.q('tr[data-row-key="centrum"]'), h.q('[data-fm-navigate=""]'));
    await settle();
    dragTo(h.q('tr[data-row-key="centrum"]'), h.q('tr[data-row-key="archive"]'));
    await settle();
    expect(ops(h).map((op) => (op as { targetFolderId: string | null }).targetFolderId)).toEqual([null, 'archive']);
  });

  it('refuses a folder into itself or below it, a folder that refuses paste, its own folder, a file and nothing', async () => {
    const h = mount();
    dragTo(h.card('projects'), h.card('projects'));
    dragTo(h.card('projects'), h.treeItem('archive'));
    dragTo(h.card('antwerpen'), h.card('shared'));
    dragTo(h.card('antwerpen'), h.q('[data-fm-navigate=""]'));
    dragTo(h.card('antwerpen'), h.card('brugge'));
    dragTo(h.card('antwerpen'), null);
    await settle();
    expect(ops(h)).toEqual([]);
  });

  it('refuses a node that refuses cut', async () => {
    const h = mount({ currentFolderId: 'shared' });
    dragTo(h.card('starter'), h.treeItem('projects'));
    await settle();
    expect(ops(h)).toEqual([]);
  });

  it('drags on touch after a hold: the long press opens the menu, and moving closes it and drags (M0 Q4)', async () => {
    vi.useFakeTimers();
    const h = mount();
    const touch = { pointerType: 'touch' };
    h.card('antwerpen').dispatchEvent(pointer('pointerdown', 10, touch));
    vi.advanceTimersByTime(600);
    h.render();
    expect(h.view().menu).not.toBeNull();
    under = h.card('projects');
    h.card('antwerpen').dispatchEvent(pointer('pointermove', 60, touch));
    h.render();
    expect(h.view().menu).toBeNull();
    expect(h.view().dragGhost).not.toBeNull();
    h.card('antwerpen').dispatchEvent(pointer('pointerup', 60, touch));
    vi.useRealTimers();
    await settle();
    expect(ops(h)).toEqual([{ kind: 'paste', mode: 'cut', sourceIds: ['antwerpen'], targetFolderId: 'projects', conflicts: {} }]);
  });

  // Today's long press listens to touch events (#329). Q4 moves it onto the same pointer gesture as the drag
  // (DragGesture's touch hold, holdMs 600), so these two specs drive pointer events only.
  it('keeps the long-press menu open when the finger lifts without moving, and moves nothing (M0 Q4)', async () => {
    vi.useFakeTimers();
    const h = mount();
    h.card('antwerpen').dispatchEvent(pointer('pointerdown', 10, { pointerType: 'touch' }));
    vi.advanceTimersByTime(600);
    h.card('antwerpen').dispatchEvent(pointer('pointerup', 10, { pointerType: 'touch' }));
    vi.useRealTimers();
    await settle();
    expect(h.view().menu).not.toBeNull();
    expect(ops(h)).toEqual([]);
  });

  it('does not start below the threshold, with a touch moved before the hold (a scroll), or with another button', async () => {
    const h = mount();
    h.card('antwerpen').dispatchEvent(pointer('pointerdown', 10));
    under = h.card('projects');
    h.card('antwerpen').dispatchEvent(pointer('pointermove', 11));
    h.card('antwerpen').dispatchEvent(pointer('pointerup', 11));
    dragTo(h.card('antwerpen'), h.card('projects'), { pointerType: 'touch' });
    dragTo(h.card('antwerpen'), h.card('projects'), { button: 2 });
    await settle();
    expect(ops(h)).toEqual([]);
  });

  it('marks the folder under the pointer, and cancels on Escape', async () => {
    const h = mount();
    h.card('antwerpen').dispatchEvent(pointer('pointerdown', 10));
    under = h.card('projects');
    h.card('antwerpen').dispatchEvent(pointer('pointermove', 60));
    h.render();
    expect(h.card('projects').dataset['dropTarget']).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    h.render();
    expect(h.card('projects').dataset['dropTarget']).toBeUndefined();
    h.card('antwerpen').dispatchEvent(pointer('pointerup', 60));
    await settle();
    expect(ops(h)).toEqual([]);
  });

  it('swallows the click that ends a drag, and only that one (S3)', async () => {
    const h = mount({ selectedIds: ['brugge'] });
    // A drag that returns to where it started still clicks there, in all three engines.
    dragTo(h.card('antwerpen'), null);
    const after = new MouseEvent('click', { bubbles: true, cancelable: true });
    h.card('antwerpen').dispatchEvent(after);
    await settle();
    expect(after.defaultPrevented).toBe(true);
    expect(h.state().selectedIds).toEqual(['brugge']);
    h.click(h.card('antwerpen'));
    expect(h.state().selectedIds).toEqual(['antwerpen']);
  });

  it('shows a ghost in the top layer with the dragged name, or the count, and none at rest (S3)', () => {
    const h = mount({ selectedIds: ['antwerpen', 'brugge'] });
    expect(h.view().dragGhost).toBeNull();
    h.card('brugge').dispatchEvent(pointer('pointerdown', 10));
    under = h.card('projects');
    h.card('brugge').dispatchEvent(pointer('pointermove', 60));
    h.render();
    // A manual popover: above any clipping ancestor; pointer-events: none in the sheet, so it is never the hit.
    expect(h.view().dragGhost).toMatchObject({ popover: 'manual' });
    expect(h.view().dragGhostText).toBe(M.itemCount(2));
    h.card('brugge').dispatchEvent(pointer('pointerup', 60));
    h.setInputs({ selectedIds: [] });
    h.render();
    h.card('antwerpen').dispatchEvent(pointer('pointerdown', 10));
    h.card('antwerpen').dispatchEvent(pointer('pointermove', 60));
    h.render();
    expect(h.view().dragGhostText).toBe('Antwerpen');
    h.card('antwerpen').dispatchEvent(pointer('pointerup', 60));
    h.render();
    expect(h.view().dragGhost).toBeNull();
  });

  it('asks about clashes as a paste does', async () => {
    const conflictResolver = vi.fn(async () => ({ action: 'rename' as const, newName: 'Gent centrum (2)' }));
    const nodes = [...NODES, { id: 'dup', parentId: null, name: 'Gent centrum', type: 'file' as const }];
    const h = mount({ nodes, conflictResolver, currentFolderId: 'gent' });
    dragTo(h.card('centrum'), h.q('[data-fm-navigate=""]'));
    await settle();
    expect(conflictResolver).toHaveBeenCalledWith({ existingNode: expect.objectContaining({ id: 'dup' }), incomingName: 'Gent centrum', mode: 'paste' });
    expect(ops(h)).toEqual([
      { kind: 'paste', mode: 'cut', sourceIds: ['centrum'], targetFolderId: null, conflicts: { centrum: { action: 'rename', newName: 'Gent centrum (2)' } } },
    ]);
  });
});

describe('M8, D17: search across folders', () => {
  it('finds nodes in every folder, each with its location', () => {
    const h = mount({ viewMode: 'list', searchScope: 'all' });
    h.search('centrum');
    expect(h.order()).toEqual(['centrum']);
    expect(h.row('centrum').texts['location']).toBe('Projects › Gent');
    expect(h.view().columns.map((c) => c.name)).toContain('location');
  });

  it('shows no Location column without a query, nor with the default scope', () => {
    const all = mount({ viewMode: 'list', searchScope: 'all' });
    expect(all.view().columns.map((c) => c.name)).not.toContain('location');
    all.dispose();
    const folder = mount({ viewMode: 'list' });
    folder.search('centrum');
    expect(folder.order()).toEqual([]);
    expect(folder.view().columns.map((c) => c.name)).not.toContain('location');
  });

  it('opens a folder hit and keeps the query, which then searches below that folder (M0 Q7)', () => {
    const h = mount({ viewMode: 'list', searchScope: 'all' });
    h.search('gent');
    expect(h.order()).toEqual(expect.arrayContaining(['gent', 'centrum']));
    h.view().onRowDblClick({ row: node('gent') } as never);
    expect(h.state().currentFolderId).toBe('gent');
    expect(h.state().searchQuery).toBe('gent');
    // Gent itself is not below Gent: only its descendants match now.
    expect(h.order()).not.toContain('gent');
    expect(h.order()).toContain('centrum');
    // A crumb widens the search again.
    h.render();
    h.click(h.q('[data-fm-navigate=""]'));
    expect(h.state().searchQuery).toBe('gent');
    expect(h.order()).toContain('gent');
  });
});

describe("M8, D18: a folder's item count", () => {
  it("shows a folder's children in the Size column", () => {
    const h = mount({ viewMode: 'list' });
    expect([h.row('projects').texts['size'], h.row('imports').texts['size']]).toEqual(['1 item', '0 items']);
    h.open('projects');
    expect(h.row('gent').texts['size']).toBe('2 items');
  });

  it('shows a dash for a lazy folder whose children are not loaded', () => {
    const h = mount({ viewMode: 'list', nodes: NODES.filter((n) => n.parentId === null), loadChildren: async () => [] });
    expect(h.row('projects').texts['size']).toBe('—');
  });
});

// ─── #481 (docs/prd/file-manager-gaps-481.md) ────────────────────────────────

type Hosted = ReturnType<typeof mount>;
const rowOf = (h: Hosted, id: string) => h.q(`tr[data-row-key="${id}"]`);

describe('#481 M2, D1: focus after opening a folder', () => {
  it('Enter on a folder row focuses the first row of the folder it opens, by key', async () => {
    const h = mount({ viewMode: 'list' });
    rowOf(h, 'projects').focus();
    h.key(rowOf(h, 'projects'), 'Enter');
    h.render();
    await frames();
    expect(document.activeElement).toBe(rowOf(h, 'gent'));
    expect(h.state().selectedIds).toEqual([]);
  });

  it('a double click on a folder row does the same', async () => {
    const h = mount({ viewMode: 'list' });
    h.view().onRowDblClick({ row: node('projects') } as never);
    h.render();
    await frames();
    expect(document.activeElement).toBe(rowOf(h, 'gent'));
  });

  it('Enter on a folder card focuses the first card of the folder it opens', async () => {
    const h = mount();
    h.card('projects').focus();
    h.key(h.card('projects'), 'Enter');
    h.render();
    await frames();
    expect(document.activeElement).toBe(h.card('gent'));
  });

  it("a double click inside a folder card (on its icon, as a user does) does the same", async () => {
    const h = mount();
    h.card('projects').firstElementChild!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    h.render();
    await frames();
    expect(document.activeElement).toBe(h.card('gent'));
  });

  it('a search hit opens with focus on the first entry the search finds below it', async () => {
    const h = mount({ viewMode: 'list', searchScope: 'all' });
    h.search('gent');
    h.render();
    h.view().onRowDblClick({ row: node('gent') } as never);
    h.render();
    await frames();
    expect(document.activeElement).toBe(rowOf(h, h.order()[0]));
  });

  it('an empty folder focuses the content pane, a region named by the open folder', async () => {
    const h = mount({ viewMode: 'list' });
    rowOf(h, 'imports').focus();
    h.key(rowOf(h, 'imports'), 'Enter');
    h.render();
    await frames();
    const pane = h.q('[data-fm-content]');
    expect(document.activeElement).toBe(pane);
    expect([pane.getAttribute('role'), pane.getAttribute('aria-label'), pane.getAttribute('tabindex')]).toEqual(['region', 'Imports', '-1']);
    // Home through its crumb: the harness reports no written-back model as an input, so open(null) would change nothing.
    h.click(h.q('[data-fm-navigate=""]'));
    h.render();
    expect(h.q('[data-fm-content]').getAttribute('aria-label')).toBe(M.home);
  });

  it('leaves focus alone when the folder opens from the tree, a crumb or the consumer', async () => {
    const h = mount({ viewMode: 'list', currentFolderId: 'gent' });
    h.view().onTreeSelect({ node: { id: 'projects' } } as never);
    h.render();
    await frames();
    expect(document.activeElement).toBe(document.body);
    h.click(h.q('[data-fm-navigate=""]'));
    h.render();
    await frames();
    expect(document.activeElement).toBe(document.body);
    h.open('projects');
    await frames();
    expect(document.activeElement).toBe(document.body);
  });

  it('a newer navigation cancels a wait that is still pending', async () => {
    const h = mount({ viewMode: 'list' });
    rowOf(h, 'projects').focus();
    // Projects' first row is not rendered yet: the core waits for it…
    h.key(rowOf(h, 'projects'), 'Enter');
    // …and the user goes elsewhere through the tree, then back, before it rendered.
    h.view().onTreeSelect({ node: { id: 'shared' } } as never);
    h.view().onTreeSelect({ node: { id: 'projects' } } as never);
    h.render();
    await frames();
    expect(document.activeElement).not.toBe(rowOf(h, 'gent'));
  });
});

describe('#481 M2, D1: Alt+↑ goes up a folder', () => {
  it('opens the parent folder and focuses the folder it came out of, in the list and the icons view', async () => {
    for (const viewMode of ['list', 'icons'] as const) {
      const h = mount({ viewMode, currentFolderId: 'gent' });
      const entry = (id: string) => (viewMode === 'list' ? rowOf(h, id) : h.card(id));
      entry('centrum').focus();
      expect(h.key(entry('centrum'), 'ArrowUp', { altKey: true }), viewMode).toBe(false);
      expect(h.state().currentFolderId, viewMode).toBe('projects');
      h.render();
      await frames();
      expect(document.activeElement, viewMode).toBe(entry('gent'));
      h.dispose();
    }
  });

  it('does nothing at the root, nor in the rename editor, and leaves the key to them', () => {
    const root = mount({ viewMode: 'list' });
    expect(root.key(rowOf(root, 'antwerpen'), 'ArrowUp', { altKey: true })).toBe(true);
    expect(root.emitted).toEqual([]);
    root.dispose();
    const h = mount({ viewMode: 'list', currentFolderId: 'gent', selectedIds: ['centrum'] });
    h.key(rowOf(h, 'centrum'), 'F2');
    h.render();
    // Option+↑ moves the caret on macOS.
    expect(h.key(h.q('.rename-input'), 'ArrowUp', { altKey: true })).toBe(true);
    expect(h.state().currentFolderId).toBe('gent');
  });

  it('does exactly what a click on the parent crumb does, with and without a search', () => {
    const outcome = (query: string, go: (h: Hosted) => void) => {
      const h = mount({ viewMode: 'list', currentFolderId: 'gent', selectedIds: ['centrum'], searchScope: 'all' });
      if (query) h.search(query);
      h.render();
      go(h);
      const s = h.state();
      const result = {
        folder: s.currentFolderId,
        selected: s.selectedIds,
        query: s.searchQuery,
        expanded: s.expandedTreeIds,
        emitted: h.emitted.map((e) => e.name),
      };
      h.dispose();
      return result;
    };
    for (const query of ['', 'centrum']) {
      const byKey = outcome(query, (h) => h.key(rowOf(h, 'centrum'), 'ArrowUp', { altKey: true }));
      const byCrumb = outcome(query, (h) => h.click(h.q('[data-fm-navigate="projects"]')));
      expect(byKey.folder, query).toBe('projects');
      expect(byKey, query).toEqual(byCrumb);
    }
  });
});

describe('#481 M3, D2: the crumbs of a composed breadcrumb', () => {
  it('marks the current crumb active and leaves aria-current to its item, with no separator of its own', () => {
    const h = mount({ currentFolderId: 'gent' });
    const crumbs = h.view().crumbs;
    expect(crumbs.map((c) => [c.key, c.active])).toEqual([
      ['', false],
      ['projects', false],
      ['gent', true],
    ]);
    expect(crumbs.map((c) => c.bag['aria-current'] ?? null)).toEqual([null, null, null]);
    expect(h.view()).not.toHaveProperty('crumbSeparator');
  });
});

// The rename editor in the list, in Gent: Centrum is renamed, and its sibling Archive's name is refused.
const editing = (o: Record<string, unknown> = {}) => {
  const h = mount({ viewMode: 'list', currentFolderId: 'gent', selectedIds: ['centrum'], ...o });
  h.key(rowOf(h, 'centrum'), 'F2');
  h.render();
  const input = h.q<HTMLInputElement>('.rename-input');
  input.focus();
  return { h, input };
};

const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

/** The id the editor names, and the node it names. */
const described = (h: Hosted) => {
  const editor = h.q<HTMLInputElement>('.rename-input');
  const id = editor.getAttribute('aria-errormessage');
  return { editor, id, message: id ? document.getElementById(id) : null };
};

describe('#481 M5, D5: a refused Enter says why, in the editor', () => {
  it('ties the message to the editor, outside the host, and does not announce it', () => {
    const { h, input } = editing();
    type(input, 'Archive');
    h.key(input, 'Enter');
    h.render();
    const { editor, id, message } = described(h);
    expect(message?.textContent).toBe(M.nameTaken('Archive'));
    expect(editor.getAttribute('aria-invalid')).toBe('true');
    expect(editor.getAttribute('aria-describedby')).toBe(id);
    expect(h.host.contains(message)).toBe(false);
    expect(ops(h)).toEqual([]);
    expect(h.state().renameTarget).toBe('centrum');
    expect(h.state().alert).toBe('');
  });

  it('clears it on the next edit', () => {
    const { h, input } = editing();
    type(input, 'Archive');
    h.key(input, 'Enter');
    type(input, 'Archive 2');
    expect(h.view().renameMessage).toBeNull();
    h.render();
    const { editor, id } = described(h);
    expect([editor.getAttribute('aria-invalid'), id, editor.getAttribute('aria-describedby')]).toEqual([null, null, null]);
  });

  it('keeps focus in the editor when the message is pressed', () => {
    const { h, input } = editing();
    type(input, 'Archive');
    h.key(input, 'Enter');
    h.render();
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    described(h).message?.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
  });
});

describe('#481 M5, D5: leaving the rename editor (renameOnLeave)', () => {
  type Leave = { node: FileSystemNode; name: string; refusal: 'name-taken' | null; cause: string };
  /** The six ways an edit ends without Enter or Escape. */
  const leave: Record<string, (h: Hosted, input: HTMLInputElement) => Promise<void>> = {
    blur: async (h) => {
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      h.q('[data-fm-search]').focus();
      await settle();
    },
    // Switching windows fires focusout on the editor and leaves it the active element.
    window: async (_h, input) => {
      vi.spyOn(document, 'hasFocus').mockReturnValue(false);
      input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await settle();
    },
    // A click on a crumb (WebKit does not focus a clicked button, and neither does jsdom).
    navigate: async (h) => {
      h.click(h.q('[data-fm-navigate="projects"]'));
      await settle();
    },
    view: async (h) => {
      h.click(h.q('[data-fm-view="icons"]'));
      await settle();
    },
    rename: async (h) => {
      h.view().selection.set(['archive']);
      h.key(rowOf(h, 'archive'), 'F2');
      await settle();
    },
    // The virtual window drops the editor's row.
    scroll: async (h) => {
      outside.add('centrum');
      h.render();
      await settle();
      await frames(1);
    },
  };
  const centrum2 = { kind: 'rename', nodeId: 'centrum', previousName: 'Gent centrum', newName: 'Centrum 2' };

  it('is asked on each of the six ways out, with the node, the name and the cause', async () => {
    for (const [cause, go] of Object.entries(leave)) {
      const renameOnLeave = vi.fn(() => 'give-up' as const);
      const { h, input } = editing({ renameOnLeave });
      type(input, 'Centrum 2');
      await go(h, input);
      expect(renameOnLeave, cause).toHaveBeenCalledTimes(1);
      expect(renameOnLeave.mock.calls[0], cause).toEqual([{ node: node('centrum'), name: 'Centrum 2', refusal: null, cause }]);
      expect(h.state().renameTarget, cause).not.toBe('centrum');
      expect([ops(h), h.events('errorReported')], cause).toEqual([[], []]);
      h.dispose();
      outside.clear();
      vi.restoreAllMocks();
    }
  });

  it('by default commits a valid name, and gives up a refused one, reported and announced', async () => {
    const valid = editing();
    type(valid.input, 'Centrum 2');
    await leave['blur'](valid.h, valid.input);
    expect(ops(valid.h)).toEqual([centrum2]);
    valid.h.dispose();
    const { h, input } = editing();
    type(input, 'Archive');
    await leave['blur'](h, input);
    expect(ops(h)).toEqual([]);
    expect(h.state().renameTarget).toBeNull();
    expect(h.events('errorReported')).toEqual([{ kind: 'name-taken', nodeId: 'centrum', name: 'Archive', message: M.nameTaken('Archive') }]);
    expect(h.state().alert).toBe(M.nameTaken('Archive'));
  });

  it("turns 'commit' on a refused name into giving up, and says it was refused", async () => {
    const renameOnLeave = vi.fn((_: Leave) => 'commit' as const);
    const { h, input } = editing({ renameOnLeave });
    type(input, 'Archive');
    await leave['blur'](h, input);
    expect(renameOnLeave.mock.calls[0]?.[0]).toMatchObject({ name: 'Archive', refusal: 'name-taken', cause: 'blur' });
    expect(ops(h)).toEqual([]);
    expect(h.events('errorReported')).toEqual([{ kind: 'name-taken', nodeId: 'centrum', name: 'Archive', message: M.nameTaken('Archive') }]);
  });

  it("keeps the editor and its message on 'blur' and 'window' when asked to", async () => {
    for (const cause of ['blur', 'window']) {
      const { h, input } = editing({ renameOnLeave: () => 'keep' });
      type(input, 'Archive');
      await leave[cause](h, input);
      expect(h.state().renameTarget, cause).toBe('centrum');
      expect(h.view().renameMessage?.text, cause).toBe(M.nameTaken('Archive'));
      expect([ops(h), h.events('errorReported')], cause).toEqual([[], []]);
      h.dispose();
      vi.restoreAllMocks();
    }
  });

  it("falls back to the default where the editor cannot stay, whatever 'keep' says", async () => {
    for (const cause of ['navigate', 'view', 'rename', 'scroll']) {
      const { h, input } = editing({ renameOnLeave: () => 'keep' });
      type(input, 'Centrum 2');
      await leave[cause](h, input);
      expect(h.state().renameTarget, cause).not.toBe('centrum');
      expect(ops(h), cause).toEqual([centrum2]);
      h.dispose();
      outside.clear();
    }
  });

  it('is asked again when a kept edit ends another way', async () => {
    const renameOnLeave = vi.fn((c: Leave) => (c.cause === 'blur' ? 'keep' : 'give-up'));
    const { h, input } = editing({ renameOnLeave });
    type(input, 'Archive');
    await leave['blur'](h, input);
    await leave['navigate'](h, input);
    expect(renameOnLeave.mock.calls.map(([c]) => c.cause)).toEqual(['blur', 'navigate']);
    expect(h.events('errorReported')).toHaveLength(1);
    expect(h.view().renameMessage).toBeNull();
  });

  it('closes the message on every way the edit ends, Escape included', async () => {
    for (const [cause, go] of [...Object.entries(leave), ['escape', async (_h: Hosted, input: HTMLInputElement) => void _h.key(input, 'Escape')] as const]) {
      const { h, input } = editing({ renameOnLeave: () => 'give-up' });
      type(input, 'Archive');
      h.key(input, 'Enter');
      expect(h.view().renameMessage?.text, cause).toBe(M.nameTaken('Archive'));
      await go(h, input);
      expect(h.view().renameMessage, cause).toBeNull();
      h.dispose();
      outside.clear();
      vi.restoreAllMocks();
    }
  });

  it('is never asked, and nothing is emitted, when the component goes away', async () => {
    const renameOnLeave = vi.fn(() => 'commit' as const);
    const { h, input } = editing({ renameOnLeave });
    type(input, 'Centrum 2');
    h.dispose();
    await settle();
    expect(renameOnLeave).not.toHaveBeenCalled();
    expect(ops(h)).toEqual([]);
  });
});

describe('#481 M5, D6: rename in the icons view goes through the prompt', () => {
  const gestures: Record<string, (h: Hosted) => void> = {
    F2: (h) => h.key(h.card('antwerpen'), 'F2'),
    toolbar: (h) => h.click(h.command('rename')),
    menu: (h) => {
      menuAt(h.card('antwerpen'));
      h.render();
      h.click(h.q('.context-menu [data-fm-command="rename"]'));
    },
  };

  it('asks with the rename intent from F2, the toolbar and the menu, and opens no editor', async () => {
    for (const [gesture, go] of Object.entries(gestures)) {
      const dialogResolver = vi.fn().mockResolvedValueOnce(null);
      const h = mount({ selectedIds: ['antwerpen'], dialogResolver });
      go(h);
      await settle();
      expect(dialogResolver, gesture).toHaveBeenCalledWith({
        kind: 'prompt',
        intent: 'rename',
        nodeId: 'antwerpen',
        label: M.renameLabel('Antwerpen'),
        defaultValue: 'Antwerpen',
      });
      expect(h.state().renameTarget, gesture).toBeNull();
      h.dispose();
    }
  });

  it('asks again with the reason after a refused name, and renames with an accepted one', async () => {
    const dialogResolver = vi.fn().mockResolvedValueOnce('Brugge').mockResolvedValueOnce('Anvers');
    const h = mount({ selectedIds: ['antwerpen'], dialogResolver });
    h.key(h.card('antwerpen'), 'F2');
    await settle();
    await settle();
    expect(dialogResolver.mock.calls[1]?.[0]).toMatchObject({ intent: 'rename', defaultValue: 'Brugge', error: M.nameTaken('Brugge') });
    expect(ops(h)).toEqual([{ kind: 'rename', nodeId: 'antwerpen', previousName: 'Antwerpen', newName: 'Anvers' }]);
    expect(h.state().alert).toBe('');
  });
});

describe("#481 M6, D7: the tree's width", () => {
  it('hands treeSize to the tree panel, and an even split without one', () => {
    expect(mount({ treeSize: 240 }).view().treeSize).toBe(240);
    expect(mount({ treeSize: '25%' }).view().treeSize).toBe('25%');
    expect(mount().view().treeSize).toBeNull();
  });

  it("writes back the tree pane's px when a divider stops, as a whole number", () => {
    const h = mount({ treeSize: 240 });
    h.view().onSplitterResizeEnd?.({ sizes: [260.4, 700], orientation: 'horizontal' });
    expect(h.changes('treeSize')).toEqual([260]);
  });
});

describe('#481 M7, D8: a custom command sees the open folder', () => {
  it('passes the open folder and its flags to enabled, on the toolbar, in the menu and when run', () => {
    const enabled = vi.fn((_: readonly FileSystemNode[], context?: { allows(op: 'upload'): boolean }) => context?.allows('upload') ?? false);
    const commands: FileManagerCustomCommand[] = [{ key: 'upload-here', label: 'Upload here', placement: 'both', enabled } as never];
    // allowUpload off: the consumer replaces the built-in Upload; the folder's own flag still decides.
    const h = mount({ commands, allowUpload: false, currentFolderId: 'gent', selectedIds: ['centrum'] });
    const toolbarButton = () => h.q<HTMLButtonElement>('[role="toolbar"] [data-fm-custom="upload-here"]');
    expect(toolbarButton().disabled).toBe(false);
    menuAt(h.card('centrum'));
    h.render();
    expect(h.q<HTMLButtonElement>('.context-menu [data-fm-custom="upload-here"]').disabled).toBe(false);
    h.click(h.q('.context-menu [data-fm-custom="upload-here"]'));
    expect(h.events('command' as never)).toHaveLength(1);
    expect(enabled.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(enabled.mock.calls.map(([, context]) => (context as { folderId?: string } | undefined)?.folderId)).toEqual(enabled.mock.calls.map(() => 'gent'));
    expect(enabled.mock.calls[0][1]).toMatchObject({ folderId: 'gent', folder: node('gent') });
    h.dispose();
    const shared = mount({ commands, allowUpload: false, currentFolderId: 'shared' });
    expect(shared.q<HTMLButtonElement>('[role="toolbar"] [data-fm-custom="upload-here"]').disabled).toBe(true);
  });
});
