<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import {
  BsFileManager,
  type FileManagerCommandEventDetail,
  type FileManagerErrorEventDetail,
  type FileSystemNode,
  type OperationEventDetail,
  type UploadCancelEventDetail,
  type UploadEntry,
  type UploadRequestEventDetail,
} from '@mintplayer/vue-bootstrap/file-manager';
import { BsCodeSnippet } from '@mintplayer/vue-bootstrap/code-snippet';
import { installBootstrap } from '@mintplayer/ui-core/bootstrap';
import { bootstrapBadgePage } from '@mintplayer/ui-core/bootstrap/badge';
import type { FileManagerInputs } from '@mintplayer/ui-core/file-manager';
import {
  LIBRARY_COLUMNS,
  LIBRARY_COMMANDS,
  LIBRARY_INITIAL_SORT,
  LIBRARY_NODES,
  LIBRARY_TREE_SIZE,
  addUploadedDrawing,
  applyOperation,
  commandText,
  createUploadSimulator,
  errorText,
  libraryHref,
  libraryIcon,
  libraryMessages,
  libraryNamesClash,
  libraryRenameOnLeave,
  libraryUploadName,
  sortText,
  treeSizeText,
} from './drawing-library';

// The kind badge is raw Bootstrap markup on this page: it installs the verbatim part itself (#452).
installBootstrap(bootstrapBadgePage);

const NODES: FileSystemNode[] = [
  { id: 'root',    parentId: null,    name: 'Documents', type: 'folder' },
  { id: 'docs',    parentId: 'root',  name: 'Letters',   type: 'folder' },
  { id: 'photos',  parentId: 'root',  name: 'Photos',    type: 'folder' },
  { id: 'readme',  parentId: 'root',  name: 'README.md', type: 'file', size: 1024 },
  { id: 'letter1', parentId: 'docs',  name: 'invite.docx', type: 'file', size: 18432 },
  { id: 'pic1',    parentId: 'photos', name: 'beach.jpg', type: 'file', size: 245760, mimeType: 'image/jpeg' },
];

const SOURCE = `<BsFileManager :nodes="NODES" root-folder-id="root" />`;

// The Drawing library (#479, docs/prd/file-manager-libraries-479.md §7): the same fixture and inputs as
// the Angular and React demos.
const libraryNodes = shallowRef<FileSystemNode[]>([...LIBRARY_NODES]);
const librarySort = shallowRef<FileManagerInputs['sortColumns']>(LIBRARY_INITIAL_SORT);
const libraryUploads = shallowRef<readonly UploadEntry[]>([]);
const libraryCommand = ref('Last command: none');
const libraryError = ref('Last error: none');
const librarySortText = computed(() => sortText(librarySort.value ?? []));
// #481 D7: the tree's width, written back when a divider moves.
const libraryTreeSize = shallowRef<FileManagerInputs['treeSize']>(LIBRARY_TREE_SIZE);
const libraryTreeSizeText = computed(() => treeSizeText(libraryTreeSize.value));
const messages = libraryMessages(() => libraryNodes.value);
const uploader = createUploadSimulator(
  (change) => (libraryUploads.value = change(libraryUploads.value)),
  (upload) => (libraryNodes.value = addUploadedDrawing(libraryNodes.value, upload)),
);
onBeforeUnmount(() => uploader.dispose());

const onOperation = (op: OperationEventDetail) => (libraryNodes.value = applyOperation(libraryNodes.value, op));
const onUploadRequest = (e: UploadRequestEventDetail) => uploader.start(e.uploads);
const onUploadCancel = (e: UploadCancelEventDetail) => uploader.cancel(e.id);
const onCommand = (e: FileManagerCommandEventDetail) => (libraryCommand.value = commandText(e));
const onErrorReported = (e: FileManagerErrorEventDetail) => (libraryError.value = errorText(e));

const LIBRARY_SOURCE = `<BsFileManager
  aria-label="Drawing library"
  :nodes="libraryNodes"
  :allow-upload="true"
  :columns="LIBRARY_COLUMNS"
  v-model:sort-columns="librarySort"
  v-model:uploads="libraryUploads"
  v-model:tree-size="libraryTreeSize"
  locale="nl-BE"
  time-zone="Europe/Brussels"
  name-comparison="case-insensitive"
  :names-clash="libraryNamesClash"
  :upload-name-of="libraryUploadName"
  accept=".dwg,.dxf"
  search-scope="all"
  :href-for="libraryHref"
  :commands="LIBRARY_COMMANDS"
  :icon-resolver="libraryIcon"
  :messages="messages"
  :rename-on-leave="libraryRenameOnLeave"
  @operation="onOperation"
  @upload-request="onUploadRequest"
  @upload-cancel="onUploadCancel"
  @command="onCommand"
  @error-reported="onErrorReported"
>
  <template #cellTemplate="{ node, column, text }">
    <span v-if="column.name === 'kind' && node.type === 'file'" class="badge text-bg-secondary">{{ text }}</span>
    <template v-else>{{ text }}</template>
  </template>
</BsFileManager>`;
</script>

<template>
  <div class="demo-page">
    <h1>File manager</h1>
    <p class="text-body-secondary">
      Splitter + treeview + datatable composed into a Syncfusion-style
      file browser. Tree on the left, list on the right, breadcrumb on top.
      Below 36rem of its own width the tree becomes a Folders drawer.
    </p>

    <section>
      <h2>Static seed</h2>
      <div class="file-manager-demo">
        <BsFileManager :nodes="NODES" root-folder-id="root" />
      </div>
    </section>

    <section>
      <h2>Source</h2>
      <BsCodeSnippet :code="SOURCE" language="html" />
    </section>

    <section>
      <h2>Drawing library</h2>
      <p>
        A folder library of drawings, as an application shows one: its own columns with a kind badge,
        newest first, dates and numbers in <code>nl-BE</code> and <code>Europe/Brussels</code>, name
        clashes that ignore case and apply to folders only (two drawings may share a name;
        <code>namesClash</code>), <code>.dwg</code> / <code>.dxf</code> uploads named without their
        extension, a search across every folder, a link to each drawing, and three commands of its own.
        <em>Shared</em> is read-only, so its <em>Upload here</em> command is disabled too: a command's
        <code>enabled</code> also receives the open folder. Drag a drawing onto a folder to move it. The tree
        starts 240 px wide, and a divider move writes the new width back through <code>v-model:tree-size</code>.
        A name that is already taken stays in the rename editor, with its message, when you click elsewhere or
        leave the window (<code>renameOnLeave</code>).
      </p>
      <div class="drawing-library border rounded">
        <BsFileManager
          aria-label="Drawing library"
          :nodes="libraryNodes"
          :allow-upload="true"
          :columns="LIBRARY_COLUMNS"
          v-model:sort-columns="librarySort"
          v-model:uploads="libraryUploads"
          v-model:tree-size="libraryTreeSize"
          locale="nl-BE"
          time-zone="Europe/Brussels"
          name-comparison="case-insensitive"
          :names-clash="libraryNamesClash"
          :upload-name-of="libraryUploadName"
          accept=".dwg,.dxf"
          search-scope="all"
          :href-for="libraryHref"
          :commands="LIBRARY_COMMANDS"
          :icon-resolver="libraryIcon"
          :messages="messages"
          :rename-on-leave="libraryRenameOnLeave"
          @operation="onOperation"
          @upload-request="onUploadRequest"
          @upload-cancel="onUploadCancel"
          @command="onCommand"
          @error-reported="onErrorReported"
        >
          <template #cellTemplate="{ node, column, text }">
            <span v-if="column.name === 'kind' && node.type === 'file'" class="badge text-bg-secondary">{{ text }}</span>
            <template v-else>{{ text }}</template>
          </template>
        </BsFileManager>
      </div>
      <div class="small text-body-secondary mt-2">
        <p class="mb-0" data-testid="library-sort">{{ librarySortText }}</p>
        <p class="mb-0" data-testid="library-command">{{ libraryCommand }}</p>
        <p class="mb-0" data-testid="library-error">{{ libraryError }}</p>
        <p>
          <span data-testid="library-tree-size">{{ libraryTreeSizeText }}</span>
          <button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" @click="libraryTreeSize = LIBRARY_TREE_SIZE">Reset the tree's width</button>
        </p>
      </div>
      <BsCodeSnippet :code="LIBRARY_SOURCE" language="html" />
    </section>
  </div>
</template>

<style scoped>
/* The file manager fills its wrapper, which gives it a size (#479: it is a size container itself). */
.file-manager-demo {
  height: 500px;
}

/* The Drawing library (#479): 480 px high, as docs/prd/file-manager-libraries-479.md §7 fixes it. */
.drawing-library {
  height: 30rem;
}
</style>
