import { useEffect, useMemo, useRef, useState } from 'react';
import { BsFileManager, type FileSystemNode, type OperationEventDetail, type UploadEntry } from '@mintplayer/react-bootstrap/file-manager';
import { BsCodeSnippet } from '@mintplayer/react-bootstrap/code-snippet';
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
import './FileManagerPage.css';

const NODES: FileSystemNode[] = [
  { id: 'root',    parentId: null,    name: 'Documents', type: 'folder' },
  { id: 'docs',    parentId: 'root',  name: 'Letters',   type: 'folder' },
  { id: 'photos',  parentId: 'root',  name: 'Photos',    type: 'folder' },
  { id: 'readme',  parentId: 'root',  name: 'README.md', type: 'file', size: 1024 },
  { id: 'letter1', parentId: 'docs',  name: 'invite.docx', type: 'file', size: 18432 },
  { id: 'pic1',    parentId: 'photos', name: 'beach.jpg', type: 'file', size: 245760, mimeType: 'image/jpeg' },
];

const SOURCE = `<BsFileManager nodes={NODES} rootFolderId="root" />`;

const LIBRARY_SOURCE = `<BsFileManager
  aria-label="Drawing library"
  nodes={nodes}
  allowUpload
  columns={LIBRARY_COLUMNS}
  sortColumns={sort}
  onSortColumnsChange={setSort}
  uploads={uploads}
  onUploadsChange={setUploads}
  treeSize={treeSize}
  onTreeSizeChange={setTreeSize}
  locale="nl-BE"
  timeZone="Europe/Brussels"
  nameComparison="case-insensitive"
  namesClash={libraryNamesClash}
  uploadNameOf={libraryUploadName}
  accept=".dwg,.dxf"
  searchScope="all"
  hrefFor={libraryHref}
  commands={LIBRARY_COMMANDS}
  iconResolver={libraryIcon}
  messages={messages}
  renameOnLeave={libraryRenameOnLeave}
  onOperation={(op) => setNodes((all) => applyOperation(all, op))}
  onUploadRequest={(e) => uploader.start(e.uploads)}
  onUploadCancel={(e) => uploader.cancel(e.id)}
  onCommand={(e) => setCommand(commandText(e))}
  onErrorReported={(e) => setError(errorText(e))}
  cellTemplate={({ node, column, text }) =>
    column.name === 'kind' && node.type === 'file' ? <span className="badge text-bg-secondary">{text}</span> : text}
/>`;

/** The Drawing library (#479, docs/prd/file-manager-libraries-479.md §7): the same fixture and inputs as the Angular and Vue demos. */
function DrawingLibrary() {
  const [nodes, setNodes] = useState<FileSystemNode[]>(() => [...LIBRARY_NODES]);
  const [sort, setSort] = useState<FileManagerInputs['sortColumns']>(LIBRARY_INITIAL_SORT);
  // React reaches no component method: the uploads move through the two-way `uploads`.
  const [uploads, setUploads] = useState<readonly UploadEntry[]>([]);
  const [command, setCommand] = useState('Last command: none');
  const [error, setError] = useState('Last error: none');
  // #481 D7: the tree's width, written back when a divider moves.
  const [treeSize, setTreeSize] = useState<FileManagerInputs['treeSize']>(LIBRARY_TREE_SIZE);
  // The delete confirmation counts the drawings in the folder as they are now.
  const latest = useRef(nodes);
  useEffect(() => {
    latest.current = nodes;
  }, [nodes]);
  const messages = useMemo(() => libraryMessages(() => latest.current), []);
  const uploader = useMemo(
    () =>
      createUploadSimulator(
        (change) => setUploads((current) => change(current)),
        (upload) => setNodes((all) => addUploadedDrawing(all, upload)),
      ),
    [],
  );
  useEffect(() => () => uploader.dispose(), [uploader]);

  return (
    <>
      <div className="drawing-library border rounded">
        <BsFileManager
          aria-label="Drawing library"
          nodes={nodes}
          allowUpload
          columns={LIBRARY_COLUMNS}
          sortColumns={sort}
          onSortColumnsChange={setSort}
          uploads={uploads}
          onUploadsChange={setUploads}
          treeSize={treeSize}
          onTreeSizeChange={setTreeSize}
          locale="nl-BE"
          timeZone="Europe/Brussels"
          nameComparison="case-insensitive"
          namesClash={libraryNamesClash}
          uploadNameOf={libraryUploadName}
          accept=".dwg,.dxf"
          searchScope="all"
          hrefFor={libraryHref}
          commands={LIBRARY_COMMANDS}
          iconResolver={libraryIcon}
          messages={messages}
          renameOnLeave={libraryRenameOnLeave}
          onOperation={(op: OperationEventDetail) => setNodes((all) => applyOperation(all, op))}
          onUploadRequest={(e) => uploader.start(e.uploads)}
          onUploadCancel={(e) => uploader.cancel(e.id)}
          onCommand={(e) => setCommand(commandText(e))}
          onErrorReported={(e) => setError(errorText(e))}
          cellTemplate={({ node, column, text }) =>
            column.name === 'kind' && node.type === 'file' ? <span className="badge text-bg-secondary">{text}</span> : text
          }
        />
      </div>
      <div className="small text-body-secondary mt-2">
        <p className="mb-0" data-testid="library-sort">{sortText(sort ?? [])}</p>
        <p className="mb-0" data-testid="library-command">{command}</p>
        <p className="mb-0" data-testid="library-error">{error}</p>
        <p>
          <span data-testid="library-tree-size">{treeSizeText(treeSize)}</span>
          <button type="button" className="btn btn-link btn-sm p-0 ms-2 align-baseline" onClick={() => setTreeSize(LIBRARY_TREE_SIZE)}>
            Reset the tree's width
          </button>
        </p>
      </div>
    </>
  );
}

export function FileManagerPage() {
  // The kind badge is raw Bootstrap markup on this page: it installs the verbatim part itself (#452).
  installBootstrap(bootstrapBadgePage);
  return (
    <div className="demo-page">
      <h1>File manager</h1>
      <p className="text-body-secondary">
        Splitter + treeview + datatable composed into a Syncfusion-style
        file browser. Tree on the left, list on the right, breadcrumb on top.
        Below 36rem of its own width the tree becomes a Folders drawer.
      </p>

      <section>
        <h2>Static seed</h2>
        <div className="file-manager-demo">
          <BsFileManager nodes={NODES} rootFolderId="root" />
        </div>
      </section>

      <section>
        <h2>Source</h2>
        <BsCodeSnippet code={SOURCE} language="tsx" />
      </section>

      <section>
        <h2>Drawing library</h2>
        <p>
          A folder library of drawings, as an application shows one: its own columns with a kind badge,
          newest first, dates and numbers in <code>nl-BE</code> and <code>Europe/Brussels</code>, name
          clashes that ignore case and apply to folders only (two drawings may share a name;{' '}
          <code>namesClash</code>), <code>.dwg</code> / <code>.dxf</code> uploads named without their
          extension, a search across every folder, a link to each drawing, and three commands of its own.
          <em> Shared</em> is read-only, so its <em>Upload here</em> command is disabled too: a command's{' '}
          <code>enabled</code> also receives the open folder. Drag a drawing onto a folder to move it. The tree
          starts 240 px wide, and a divider move writes the new width back through <code>treeSize</code> /{' '}
          <code>onTreeSizeChange</code>. A name that is already taken stays in the rename editor, with its
          message, when you click elsewhere or leave the window (<code>renameOnLeave</code>).
        </p>
        <DrawingLibrary />
        <BsCodeSnippet code={LIBRARY_SOURCE} language="tsx" />
      </section>
    </div>
  );
}
