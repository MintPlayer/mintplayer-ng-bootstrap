import { announceToPage } from '@mintplayer/ui-core/announce';
import { defineCore, type CoreBag } from '@mintplayer/ui-core/component';
import { hydratedAttr } from '@mintplayer/ui-core/store';
import { listFiles, readEntries, takeEntries, type FoundFile } from './read-entries';

/**
 * A file drop zone with a list of the files added (#458 M7).
 *
 *   <div class="file-upload">
 *     <div class="dropzone border p-5" role="region" aria-label=<label> [data-dragging]>
 *       <input type="file" id=<id>-input class="dropzone-input" multiple [name] [accept] aria-label=…>
 *       <span class="h3 d-block" aria-hidden="true">Drop your files here</span>
 *       <label class="btn btn-primary" for=<id>-input>Browse for files</label>
 *       (with `folders`:)
 *       <input type="file" id=<id>-folder class="dropzone-folder-input" webkitdirectory [name] aria-label=…>
 *       <label class="btn btn-primary" for=<id>-folder>Browse for a folder</label>
 *     </div>
 *     <ul class="list-group files-list">
 *       <li class="list-group-item">  (fileTemplate slot, or the default:)
 *         name, size, <div class="progress" role="progressbar" aria-label=… aria-valuenow=…>
 *       </li>
 *     </ul>
 *   </div>
 *
 * The native file input is the control: it is stretched over the zone, so a click anywhere
 * (or a file dropped on it) chooses files, and the browse button is its label. Hydrated, the
 * core adds the chosen or dropped files to the two-way `files` list, emits `filesDropped`
 * with the batch and announces it; the zone highlights while a file is dragged over it.
 *
 * With `folders` (#517) a second button chooses a folder, and dropped folders are walked:
 * everything found comes in one `filesDropped`, each file with its `path`, once the walk is
 * done. Meanwhile the zone is `aria-busy`. `listed` decides which files get a row; the others
 * are in `files` and `filesDropped` all the same. What couldn't be read is named in
 * `filesUnreadable`.
 *
 * No-JS tier 1 with `name`: the input submits its files with the form, and so does the folder
 * input, whose file names are then relative paths. Without `name` the zone still renders;
 * there is nothing to list until JavaScript runs.
 */

export interface FileUpload {
  file: File;
  /**
   * The file's place below what was dropped or chosen, the top folder first:
   * `project/a Files/scan.rwcx`. A file on its own has its name.
   */
  path: string;
  /** Bytes uploaded so far, out of `file.size`. The consumer updates it. */
  progress: number;
  index: number;
}

export interface FileUploadInputs {
  /** The files added so far (two-way). */
  files: FileUpload[];
  /** The input's form name; null submits nothing. */
  name: string | null;
  /** The input's `accept` filter, e.g. `image/*,.pdf`. */
  accept: string | null;
  multiple: boolean;
  disabled: boolean;
  /** Takes folders too: a second button, and dropped folders are walked. */
  folders: boolean;
  /** Which files get a row; null lists them all. A file left out is still in `files` and `filesDropped`. */
  listed: ((upload: FileUpload) => boolean) | null;
  dropFilesCaption: string;
  browseFilesCaption: string;
  browseFolderCaption: string;
  /** Replaces `dropFilesCaption` while a dropped folder is read. */
  readingFolderCaption: string;
  /** Names the drop zone region. A consumer `aria-label` wins. */
  label: string;
  /** Names the file input. */
  inputLabel: string;
  /** Names the folder input. */
  folderInputLabel: string;
  /** Live-region announcement after one file is added. Override to translate. */
  fileAddedAnnouncement: (fileName: string) => string;
  /** Live-region announcement after several files are added at once. Override to translate. */
  filesAddedAnnouncement: (count: number) => string;
  /** Announcement after one folder and nothing else; the count can be 0. Override to translate. */
  folderAddedAnnouncement: (folderName: string, count: number) => string;
  /** Accessible name of the default row's progress bar. Override to translate. */
  progressLabel: (fileName: string) => string;
  /** Formats a byte count for the default row; null uses formatBytes. Override to localise. */
  formatSize: ((bytes: number) => string) | null;
}

export interface FileUploadRow {
  readonly key: number;
  readonly upload: FileUpload;
  readonly item: CoreBag;
  readonly name: string;
  readonly size: string;
  readonly progress: CoreBag;
  readonly bar: CoreBag;
  /** The bar's width, as a geometry custom property. */
  readonly barStyle: Record<string, string>;
}

/** The folder input and its button. */
export interface FileUploadFolder {
  readonly input: CoreBag;
  readonly browse: CoreBag;
  readonly caption: string;
}

export interface FileUploadView {
  readonly root: CoreBag;
  readonly zone: CoreBag;
  readonly input: CoreBag;
  readonly caption: CoreBag;
  readonly dropFilesCaption: string;
  readonly browseFilesCaption: string;
  readonly browse: CoreBag;
  /** Null without `folders`. */
  readonly folder: FileUploadFolder | null;
  readonly list: CoreBag;
  readonly rows: readonly FileUploadRow[];
}

/** `2048` → `2 KB`, binary multiples, at most two decimals. */
export function formatBytes(value: number, decimals = 2): string {
  if (!value) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
  // Clamped: below 1 byte the log is negative, and past the last unit there is no name.
  const i = Math.min(sizes.length - 1, Math.max(0, Math.floor(Math.log(value) / Math.log(k))));
  return `${parseFloat((value / Math.pow(k, i)).toFixed(Math.max(0, decimals)))} ${sizes[i]}`;
}

export const FILE_UPLOAD_INPUT_ATTR = 'data-file-upload-input';

export function connectFileUpload(
  inputs: FileUploadInputs,
  files: readonly FileUpload[],
  dragging: boolean,
  id: string,
  hydrated: boolean,
  consumerLabel: string | null = null,
  reading = false,
): FileUploadView {
  const inputId = `${id}-input`;
  const folderId = `${id}-folder`;
  const button = `btn btn-primary position-relative${inputs.disabled ? ' disabled' : ''}`;
  const { listed } = inputs;
  return {
    root: { class: 'file-upload', ...hydratedAttr(hydrated) },
    zone: {
      class: 'dropzone border position-relative p-5',
      role: 'region',
      'aria-label': consumerLabel ?? inputs.label,
      'data-dragging': dragging ? '' : null,
      'data-disabled': inputs.disabled ? '' : null,
      'aria-busy': reading ? 'true' : null,
    },
    input: {
      type: 'file',
      id: inputId,
      class: 'dropzone-input',
      name: inputs.name,
      accept: inputs.accept,
      multiple: inputs.multiple ? '' : null,
      disabled: inputs.disabled ? '' : null,
      'aria-label': inputs.inputLabel,
      [FILE_UPLOAD_INPUT_ATTR]: '',
    },
    caption: { class: 'h3 d-block', 'aria-hidden': 'true' },
    dropFilesCaption: reading ? inputs.readingFolderCaption : inputs.dropFilesCaption,
    browseFilesCaption: inputs.browseFilesCaption,
    browse: { class: `${button} browse-files`, for: inputId },
    folder: inputs.folders
      ? {
          input: {
            type: 'file',
            id: folderId,
            class: 'dropzone-folder-input',
            webkitdirectory: '',
            name: inputs.name,
            disabled: inputs.disabled ? '' : null,
            'aria-label': inputs.folderInputLabel,
            [FILE_UPLOAD_INPUT_ATTR]: '',
          },
          browse: { class: `${button} browse-folder`, for: folderId },
          caption: inputs.browseFolderCaption,
        }
      : null,
    list: { class: 'list-group files-list' },
    rows: (listed ? files.filter((upload) => listed(upload)) : files).map((upload) => {
      const size = upload.file.size;
      const progress = Math.min(Math.max(upload.progress, 0), size);
      return {
        key: upload.index,
        upload,
        item: { class: 'list-group-item' },
        name: upload.file.name,
        size: (inputs.formatSize ?? formatBytes)(size),
        progress: {
          class: 'progress',
          role: 'progressbar',
          'aria-label': inputs.progressLabel(upload.file.name),
          'aria-valuemin': '0',
          'aria-valuemax': String(size),
          'aria-valuenow': String(progress),
        },
        bar: { class: 'progress-bar' },
        barStyle: { '--mp-file-upload-progress': `${size ? (progress / size) * 100 : 0}%` },
      };
    }),
  };
}

/** The files found, numbered on from the files already added. */
export function toUploads(found: readonly FoundFile[], added: readonly FileUpload[] = []): FileUpload[] {
  // Not the length: after the consumer removed a row, that number can be taken, and it is a row's key.
  const from = added.reduce((next, upload) => Math.max(next, upload.index + 1), 0);
  return found.map(({ file, path }, i) => ({ file, path, progress: 0, index: from + i }));
}

/** The top folder's name when every chosen file came from one. */
const chosenFolder = (input: HTMLInputElement, [first]: readonly FoundFile[]): string | null =>
  input.hasAttribute('webkitdirectory') && first?.path.includes('/') ? first.path.split('/')[0] : null;

export const fileUploadCore = defineCore<
  FileUploadInputs,
  { files: FileUpload[]; dragging: boolean; reading: number },
  { view: FileUploadView },
  { filesChange: FileUpload[]; filesDropped: FileUpload[]; filesUnreadable: string[] }
>({
  state: (inputs) => ({ files: inputs.files ?? [], dragging: false, reading: 0 }),
  view: ({ inputs, state, id, hydrated, label }) => ({
    view: connectFileUpload(inputs, state.files, state.dragging, id, hydrated, label, state.reading > 0),
  }),
  attach: (api) => {
    const host = api.host;
    const announce = (message: string) => announceToPage(host.ownerDocument, message, 'polite');
    /** One gesture's files. `folder` names the folder when the gesture was one folder and nothing else. */
    const add = (found: readonly FoundFile[], folder: string | null = null) => {
      const inputs = api.inputs();
      if (found.length) {
        const current = api.state().files;
        const added = toUploads(found, current);
        api.setState({ files: [...current, ...added] });
        api.emit('filesDropped', added);
      }
      if (folder !== null) announce(inputs.folderAddedAnnouncement(folder, found.length));
      else if (found.length === 1) announce(inputs.fileAddedAnnouncement(found[0].file.name));
      else if (found.length) announce(inputs.filesAddedAnnouncement(found.length));
    };
    const addDropped = async (data: DataTransfer | null) => {
      if (!api.inputs().folders) return add(listFiles(data?.files));
      // The browser empties the drop when the handler returns: take everything before the first await.
      const taken = takeEntries(data);
      if (taken.files) return add(taken.files);
      api.setState({ reading: api.state().reading + 1 });
      const { found, unreadable } = await readEntries(taken, api.signal);
      if (api.signal.aborted) return;
      api.setState({ reading: api.state().reading - 1 });
      if (unreadable.length) api.emit('filesUnreadable', [...unreadable]);
      // "No files in …" would be wrong about a folder that couldn't be read.
      if (found.length || !unreadable.length) add(found, taken.folder);
    };
    const ownInput = (target: EventTarget | null): HTMLInputElement | null => {
      const el = target as HTMLInputElement | null;
      return el?.hasAttribute?.(FILE_UPLOAD_INPUT_ATTR) && host.contains(el) ? el : null;
    };
    const onChange = (event: Event) => {
      const input = ownInput(event.target);
      if (!input) return;
      const found = listFiles(input.files, true);
      add(found, chosenFolder(input, found));
      // With no form name the list holds the files; clearing the input lets the same file be
      // chosen again. A named input keeps its files, because they are what the form submits.
      if (!api.inputs().name) input.value = '';
    };
    const dragging = (on: boolean) => {
      if (api.state().dragging !== on) api.setState({ dragging: on });
    };
    const onDragOver = (event: DragEvent) => {
      if (api.inputs().disabled) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.dataTransfer) return;
      event.dataTransfer.dropEffect = 'copy';
      dragging(true);
    };
    const onDragLeave = (event: DragEvent) => {
      // Moving between the zone's own children fires a leave too: only leaving the host counts.
      if (event.relatedTarget && host.contains(event.relatedTarget as Node)) return;
      dragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (api.inputs().disabled) return;
      event.preventDefault();
      event.stopPropagation();
      dragging(false);
      void addDropped(event.dataTransfer);
    };
    host.addEventListener('change', onChange);
    host.addEventListener('dragover', onDragOver);
    host.addEventListener('dragleave', onDragLeave);
    host.addEventListener('drop', onDrop);
    return () => {
      host.removeEventListener('change', onChange);
      host.removeEventListener('dragover', onDragOver);
      host.removeEventListener('dragleave', onDragLeave);
      host.removeEventListener('drop', onDrop);
      // The walks under way end with this attach.
      if (api.state().reading) api.setState({ reading: 0 });
    };
  },
  inputsChanged: (api, prev) => {
    const files = api.inputs().files ?? [];
    if (files === prev.files || files === api.state().files) return;
    api.setState({ files });
  },
});
