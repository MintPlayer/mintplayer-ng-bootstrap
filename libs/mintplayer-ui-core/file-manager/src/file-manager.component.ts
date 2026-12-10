import type { ComponentGroup } from '@mintplayer/ui-core/component';

/**
 * The file manager's manifest (PRD #437 D10, #479, #481): `@mintplayer/nx-component-compiler`
 * generates `bs-file-manager` (Angular), `BsFileManager` (React, Vue) and
 * `mp-file-manager` (Lit) from it, the core in `file-manager.core.ts` and the
 * template in `templates/`. It composes the breadcrumb, the splitter, the
 * treeview, the datatable, the progress bar and the popover panel, which install
 * their own Bootstrap parts: its own markup uses none (#481 D2, D3).
 */
export default {
  group: 'file-manager',
  style: { scope: 'file-manager' },
  components: {
    'file-manager': {
      core: 'fileManagerCore',
      doc: [
        'A file browser (#437, #479): a folder tree and the open folder as a list or as icon cards, with a breadcrumb,',
        'a toolbar, search, a context menu, inline rename, file drop, drag to move and an uploads panel. It renders',
        'intents (`operation`, `uploadRequest`, `nodeOpen`, `command`); the consumer owns `nodes` and the backend.',
        'Two-way: `currentFolderId`, `selectedIds`, `viewMode`, `sortColumns`, `uploads`, `pending`, `treeSize`. Strings',
        'come from `messages`, dates and numbers from `locale` and `timeZone`. The `cellTemplate` slot renders the cells',
        'of the column objects in `columns`. Below 36rem of its own width the tree becomes a Folders drawer. Opening a',
        'folder from the content focuses its first entry; Alt+↑ goes up. `renameOnLeave` decides a rename left',
        'without Enter or Escape.',
      ].join('\n'),
      inputs: {
        type: 'FileManagerInputs',
        fields: {
          nodes: { default: '[]', kind: false },
          rootFolderId: { default: 'null', kind: 'string' },
          currentFolderId: { default: 'null', kind: 'string', model: true },
          allowUpload: { default: 'false', kind: 'boolean' },
          allowOperations: { default: 'true', kind: false },
          viewMode: { default: "'list'", kind: 'string', model: true },
          selectionMode: { default: "'multiple'", kind: 'string' },
          selectedIds: { default: '[]', kind: false, model: true },
          searchPlaceholder: { default: 'null', kind: 'string' },
          iconResolver: { default: 'null', kind: false },
          messages: { default: 'null', kind: false },
          dialogResolver: { default: 'null', kind: false },
          conflictResolver: { default: 'null', kind: false },
          loadChildren: { default: 'null', kind: false },
          uploads: { default: '[]', kind: false, model: true },
          pending: { default: '{}', kind: false, model: true },
          locale: { default: 'null', kind: 'string' },
          timeZone: { default: 'null', kind: 'string' },
          columns: { default: 'null', kind: false },
          sortColumns: { default: '[]', kind: false, model: true },
          nameComparison: { default: "'exact'", kind: 'string' },
          namesClash: { default: 'null', kind: false },
          uploadNameOf: { default: 'null', kind: false },
          accept: { default: 'null', kind: 'string' },
          commands: { default: '[]', kind: false },
          hrefFor: { default: 'null', kind: false },
          searchScope: { default: "'folder'", kind: 'string' },
          renameOnLeave: { default: 'null', kind: false },
          treeSize: { default: 'null', kind: false, model: true },
        },
      },
      outputs: {
        navigate: { type: 'NavigateEventDetail', doc: 'The user opened a folder.' },
        nodeOpen: { type: 'NodeOpenEventDetail', doc: 'A file was opened (double click or Enter).' },
        selectionChanged: { type: 'FileManagerSelectionEventDetail', doc: 'The selection changed.' },
        uploadRequest: { type: 'UploadRequestEventDetail', doc: 'Files were dropped or picked, after `accept` and conflict resolution.' },
        uploadCancel: { type: 'UploadCancelEventDetail', doc: 'The user cancelled an upload: abort its request.' },
        operation: { type: 'OperationEventDetail', doc: 'Rename, delete, new folder or paste (a drag to move is a cut paste): the consumer applies it.' },
        command: { type: 'FileManagerCommandEventDetail', doc: 'One of `commands` was chosen, with the selected nodes and the open folder.' },
        errorReported: {
          type: 'FileManagerErrorEventDetail',
          doc: '`reportError()` was called, `accept` refused a file, or a rename left on a refused name was given up.',
        },
        childrenLoaded: { type: 'ChildrenLoadedEventDetail', doc: "A lazy folder's children arrived." },
      },
      methods: {
        type: 'FileManagerMethods',
        fields: {
          markPending: { doc: 'Mark a node busy while the backend works on it.' },
          clearPending: { doc: "Clear a node's busy mark." },
          reportError: { doc: 'Fire `errorReported` with this message.' },
          reportUploadProgress: { doc: "Move an upload: `{ progress?, status?, error?, phase? }`." },
          clearUpload: { doc: 'Stop tracking an upload.' },
        },
      },
    },
  },
} satisfies ComponentGroup;
