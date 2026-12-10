import { afterEach, describe, expect, it, vi } from 'vitest';
import './generated';
import type { MpFileManager } from './generated';
import type { FileSystemNode, UploadEntry } from '@mintplayer/ui-core/file-manager';

/**
 * #479 (docs/prd/file-manager-libraries-479.md) in the generated Lit front: the
 * real template renders what the core's new bags describe. Written before the
 * code (plan M1): red until M4 to M6 land. The list view's cell template is
 * S2's to settle, and the narrow layout needs a browser (the shared e2e suite).
 */
const TREE: FileSystemNode[] = [
  { id: 'projects', parentId: null, name: 'Projects', type: 'folder' },
  { id: 'gent', parentId: 'projects', name: 'Gent', type: 'folder' },
  { id: 'antwerpen', parentId: null, name: 'Antwerpen', type: 'file', size: 2048 },
  { id: 'brugge', parentId: null, name: 'Brugge', type: 'file', size: 4096 },
];

let fm: MpFileManager;

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Two passes: the first client render, then the hydrated one (controls enable once live). */
async function settle(): Promise<void> {
  await fm.updateComplete;
  await frame();
  await fm.updateComplete;
  await Promise.all([...fm.querySelectorAll('[data-mp-owned]')].map((el) => (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete));
  await fm.updateComplete;
}

async function mount(setup: (el: MpFileManager) => void = () => undefined): Promise<MpFileManager> {
  fm = document.createElement('mp-file-manager') as MpFileManager;
  fm.viewMode = 'icons';
  fm.nodes = TREE.map((n) => ({ ...n }));
  setup(fm);
  document.body.appendChild(fm);
  await settle();
  return fm;
}

afterEach(() => {
  fm?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const card = (name: string) => [...fm.querySelectorAll<HTMLElement>('.icon-card')].find((c) => c.querySelector('.file-name')!.textContent!.trim() === name)!;
const click = (el: Element, init: MouseEventInit = {}) => {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(event);
  return event;
};

function record<T>(type: string): T[] {
  const seen: T[] = [];
  fm.addEventListener(type, (e) => seen.push((e as CustomEvent<T>).detail));
  return seen;
}

/** An element's accessible name, from aria-label or aria-labelledby. */
function nameOf(el: Element): string {
  const label = el.getAttribute('aria-label');
  if (label) return label;
  const ids = el.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
  return ids.map((id) => fm.querySelector(`[id="${id}"]`)?.textContent?.trim() ?? '').join(' ');
}

describe('mp-file-manager #479: files as links (D15)', () => {
  const hrefFor = (n: FileSystemNode) => (n.type === 'file' ? `/drawings/${n.id}` : null);

  it('renders a linked file as an option link, and a folder as a button', async () => {
    await mount((el) => (el.hrefFor = hrefFor));
    const linked = card('Antwerpen');
    expect([linked.tagName, linked.getAttribute('href'), linked.getAttribute('role')]).toEqual(['A', '/drawings/antwerpen', 'option']);
    expect(card('Projects').tagName).toBe('BUTTON');
  });

  it('selects a linked card on click without following it', async () => {
    await mount((el) => (el.hrefFor = hrefFor));
    const event = click(card('Antwerpen'));
    await settle();
    expect(event.defaultPrevented).toBe(true);
    expect(fm.selectedIds).toEqual(['antwerpen']);
  });
});

describe('mp-file-manager #479: the Folders button (D8)', () => {
  it('renders beside the breadcrumb, closed, controlling the tree pane', async () => {
    await mount();
    // #481 D2: beside the breadcrumb's nav, not in it.
    const button = fm.querySelector<HTMLButtonElement>('.breadcrumb-bar > [data-fm-folders]')!;
    expect(button.closest('nav')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.disabled).toBe(false);
    expect(button.textContent!.trim()).toBe('Folders');
    const pane = fm.querySelector<HTMLElement>('.tree-pane')!;
    expect(pane.id).not.toBe('');
    expect(button.getAttribute('aria-controls')).toBe(pane.id);
  });

  it('opens and closes the drawer', async () => {
    await mount();
    const button = () => fm.querySelector<HTMLButtonElement>('.breadcrumb-bar > [data-fm-folders]')!;
    click(button());
    await settle();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    click(button());
    await settle();
    expect(button().getAttribute('aria-expanded')).toBe('false');
  });
});

describe('mp-file-manager #479: the uploads panel (D10)', () => {
  const upload = (o: Partial<UploadEntry> = {}): UploadEntry => ({
    id: 'u1',
    file: new File(['x'], 'Leuven.dwg'),
    name: 'Leuven',
    targetFolderId: null,
    progress: 40,
    status: 'uploading',
    phase: 'Converting…',
    ...o,
  });
  const panel = () => fm.querySelector<HTMLElement>('[role="region"][aria-label="Uploads"]');

  it('is absent without uploads', async () => {
    await mount((el) => (el.allowUpload = true));
    expect(panel()).toBeNull();
  });

  it('shows each upload by name, with a progress bar named after it', async () => {
    await mount((el) => (el.allowUpload = true));
    fm.uploads = [upload({ phase: null })];
    await settle();
    expect(panel()!.textContent).toContain('Leuven');
    const bar = panel()!.querySelector('[role="progressbar"], progress')!;
    expect(bar.getAttribute('aria-valuenow') ?? bar.getAttribute('value')).toBe('40');
    expect(nameOf(bar)).toContain('Leuven');
  });

  it('shows the phase as the status, with a bar of unknown progress (S5)', async () => {
    await mount((el) => (el.allowUpload = true));
    fm.uploads = [upload()];
    await settle();
    expect(panel()!.textContent).toContain('Converting…');
    const bar = panel()!.querySelector('[role="progressbar"]')!;
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    expect(nameOf(bar)).toContain('Leuven');
  });

  it('cancels an upload from its Cancel button', async () => {
    await mount((el) => (el.allowUpload = true));
    fm.uploads = [upload()];
    await settle();
    const cancels = record<{ id: string }>('uploadcancel');
    const cancel = panel()!.querySelector<HTMLButtonElement>('[data-fm-upload-cancel="u1"]')!;
    expect(cancel.getAttribute('aria-label')).toContain('Leuven');
    click(cancel);
    await settle();
    expect(cancels.map((c) => c.id)).toEqual(['u1']);
    expect(fm.uploads[0].status).toBe('cancelled');
    expect(panel()!.querySelector('[data-fm-upload-cancel="u1"]')).toBeNull();
    expect(panel()!.querySelector('[data-fm-upload-dismiss="u1"]')).not.toBeNull();
  });
});

describe("mp-file-manager #479: command icons and the consumer's commands (D13, D14)", () => {
  it("draws the resolver's icons in the toolbar, and runs a consumer command on the selection", async () => {
    await mount((el) => {
      el.iconResolver = (key: string) => (key.startsWith('command:') || key === 'export' ? `<svg data-icon="${key}"></svg>` : undefined);
      el.commands = [{ key: 'export-dxf', label: 'Export DXF', iconKey: 'export', placement: 'toolbar', enabled: (s) => s.length > 0 }];
    });
    expect(fm.querySelector('.toolbar [data-fm-command="newFolder"] svg[data-icon="command:newFolder"]')).not.toBeNull();
    const exportButton = () => fm.querySelector<HTMLButtonElement>('.toolbar [data-fm-custom="export-dxf"]')!;
    expect(exportButton().textContent).toContain('Export DXF');
    expect(exportButton().querySelector('svg[data-icon="export"]')).not.toBeNull();
    expect(exportButton().disabled).toBe(true);
    const runs = record<{ key: string; nodes: FileSystemNode[]; folderId: string | null }>('command');
    click(card('Antwerpen'));
    await settle();
    click(exportButton());
    await settle();
    expect(runs.map((r) => [r.key, r.nodes.map((n) => n.id), r.folderId])).toEqual([['export-dxf', ['antwerpen'], null]]);
  });
});
