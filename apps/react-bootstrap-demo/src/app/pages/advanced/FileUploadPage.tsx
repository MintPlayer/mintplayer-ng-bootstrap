import { useEffect, useRef, useState } from 'react';
import { BsCodeSnippet } from '@mintplayer/react-bootstrap/code-snippet';
import { BsFileUpload, type FileUpload } from '@mintplayer/react-bootstrap/file-upload';

const SOURCE = `import { BsFileUpload, type FileUpload } from '@mintplayer/react-bootstrap/file-upload';

const [files, setFiles] = useState<FileUpload[]>([]);
<BsFileUpload files={files} onFilesChange={setFiles} onFilesDropped={upload} />`;

const FOLDER_SOURCE = `<BsFileUpload folders listed={isText} files={files} onFilesChange={setFiles}
  onFilesDropped={read} onFilesUnreadable={warn} />`;

const isText = (upload: FileUpload) => /\.(txt|md)$/i.test(upload.path);

const CUSTOM_SOURCE = `<BsFileUpload files={files} onFilesChange={setFiles} onFilesDropped={upload}
  fileTemplate={({ upload }) => (
    <div className="d-flex gap-2">
      <span className="flex-grow-1">{upload.file.name}</span>
      <button type="button" onClick={() => remove(upload)}>Remove</button>
    </div>
  )}
/>`;

/** Simulates an upload: a tenth of each new file every half second. */
function useFakeUpload() {
  const [files, setFiles] = useState<FileUpload[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setInterval>>());
  useEffect(() => () => [...timers.current].forEach((timer) => clearInterval(timer)), []);
  const upload = (added: FileUpload[]) => {
    const indices = new Set(added.map((u) => u.index));
    let steps = 0;
    const timer = setInterval(() => {
      setFiles((list) => list.map((u) => indices.has(u.index)
        ? { ...u, progress: Math.min(u.file.size, u.progress + Math.max(1, u.file.size / 10)) }
        : u));
      if (++steps >= 10) {
        clearInterval(timer);
        timers.current.delete(timer);
      }
    }, 500);
    timers.current.add(timer);
  };
  const remove = (upload: FileUpload) => setFiles((list) => list.filter((u) => u !== upload));
  return { files, setFiles, upload, remove };
}

function FolderDemo() {
  const [files, setFiles] = useState<FileUpload[]>([]);
  const [unreadable, setUnreadable] = useState<string[]>([]);
  const missing = unreadable.length ? ` Not readable: ${unreadable.join(', ')}.` : '';
  const result = files.length || missing
    ? `${files.length} found, ${files.filter(isText).length} listed. First: ${files[0]?.path ?? 'none'}.${missing}`
    : 'Nothing is sent: the files stay on this computer.';
  return (
    <>
      <BsFileUpload
        folders
        name="folder-demo"
        label="Folder drop zone"
        listed={isText}
        files={files}
        onFilesChange={setFiles}
        onFilesUnreadable={setUnreadable}
      />
      <p className="text-body-secondary mt-2" data-testid="folder-result">{result}</p>
    </>
  );
}

export function FileUploadPage() {
  const basic = useFakeUpload();
  const custom = useFakeUpload();
  return (
    <div className="demo-page">
      <h1>File upload</h1>
      <p className="text-body-secondary">
        <code>BsFileUpload</code> is a drop zone over a native file input: drop files on it, click it or use the browse
        button. Each batch is added to <code>files</code>, reported through <code>onFilesDropped</code> and announced
        to screen readers. Rows show the name, size and a progress bar you update; <code>fileTemplate</code> replaces
        a row. With <code>name</code> the input submits its files with a form, no JavaScript needed.
      </p>

      <section>
        <h2>Basic usage</h2>
        <BsFileUpload files={basic.files} onFilesChange={basic.setFiles} onFilesDropped={basic.upload} />
        <BsCodeSnippet code={SOURCE} language="tsx" />
      </section>

      <section>
        <h2>Folders</h2>
        <p>
          With <code>folders</code> a second button chooses a folder, and a dropped folder is read with everything below
          it. Each file has its <code>path</code>. <code>listed</code> decides which files get a row, here the text and
          Markdown files; the others are in <code>files</code> and <code>onFilesDropped</code> all the same. Without it
          every file gets a row, so filter when a folder can hold thousands. Files that cannot be read are named in{' '}
          <code>onFilesUnreadable</code>.
        </p>
        <p>
          Chrome and Edge ask whether to upload every file of a chosen folder, even when the page only reads them. They
          don&apos;t ask for a drop. If nothing leaves the computer, as here, say so beside the button.
        </p>
        <FolderDemo />
        <BsCodeSnippet code={FOLDER_SOURCE} language="tsx" />
      </section>

      <section>
        <h2>Custom rows</h2>
        <BsFileUpload
          files={custom.files}
          onFilesChange={custom.setFiles}
          onFilesDropped={custom.upload}
          fileTemplate={({ upload }) => (
            <div className="d-flex align-items-center gap-2">
              <span className="flex-grow-1 text-truncate">{upload.file.name}</span>
              <span className="text-body-secondary">{upload.progress >= upload.file.size ? 'Done' : 'Uploading…'}</span>
              <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => custom.remove(upload)}>
                Remove
              </button>
            </div>
          )}
        />
        <BsCodeSnippet code={CUSTOM_SOURCE} language="tsx" />
      </section>
    </div>
  );
}
