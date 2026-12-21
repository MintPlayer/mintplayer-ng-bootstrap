// Folders dropped and chosen, with real files on disk (#517 S1-S3).
//   node docs/prd/spikes/issue-517/probe.mjs <an empty work folder> [engines=chromium,firefox,webkit]
// A real folder drop needs CDP's Input.dispatchDragEvent, so only Chromium has one here. Choosing a folder
// (setInputFiles), a drop made up in script and a form submit run in every engine.
import { createServer } from 'node:http';
import { closeSync, existsSync, ftruncateSync, mkdirSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const work = resolve(process.argv[2]);
const engines = (process.argv[3] ?? 'chromium,firefox,webkit').split(',');
const project = join(work, 'project');
const big = join(work, 'big');

const put = (...parts) => {
  const file = join(work, ...parts);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, parts.join('/'));
};
if (!existsSync(project)) {
  put('loose.job');
  put('project', 'a.job');
  put('project', 'a Files', 'SdeDatabase.rwi', 'scan.rwcx');
  put('project', 'a Files', 'é #1 100%.txt');
  put('project', '.hidden');
  put('project', '.dot', 'inside.txt');
  put('project', 'Thumbs.db');
  mkdirSync(join(project, 'empty'));
  for (let i = 0; i < 250; i++) put('project', 'photos', `p${i}.jpg`);
  for (let d = 0; d < 50; d++) for (let i = 0; i < 100; i++) put('big', `d${d}`, `f${i}.jpg`);
}

const PAGE = `<!doctype html><meta charset="utf-8"><style>body{margin:0}#zone{position:relative;width:400px;height:200px;background:#eee}
  #files{position:absolute;inset:0;width:100%;height:100%;opacity:0}</style>
<form id="form" method="post" action="/submit" enctype="multipart/form-data">
<div id="zone"><input type="file" id="files" name="files" multiple></div>
<input type="file" id="folder" name="folder" webkitdirectory></form>
<script>
const readAll = (reader) => new Promise((ok, no) => reader.readEntries(ok, no));
const fileOf = (entry) => new Promise((ok, no) => entry.file(ok, no));
window.sizes = [];
async function walk(entry, out, bad, parallel) {
  try {
    if (entry.isFile) { const file = await fileOf(entry); out.push({ path: entry.fullPath, rel: file.webkitRelativePath, size: file.size, file }); return; }
    const reader = entry.createReader();
    const all = [];
    for (;;) { const batch = await readAll(reader); if (!batch.length) break; sizes.push(batch.length); all.push(...batch); }
    if (parallel) await Promise.all(all.map((e) => walk(e, out, bad, parallel)));
    else for (const e of all) await walk(e, out, bad, parallel);
  } catch (error) { bad.push({ path: entry.fullPath, error: error.name }); }
}
const zone = document.getElementById('zone');
zone.addEventListener('dragover', (e) => e.preventDefault());
zone.addEventListener('drop', (e) => {
  e.preventDefault();
  const items = [...e.dataTransfer.items];
  window.flat = [...e.dataTransfer.files].map((f) => ({ name: f.name, size: f.size, type: f.type }));
  window.entries = items.map((i) => i.webkitGetAsEntry?.() ?? null);
  window.kinds = items.map((i) => ({ kind: i.kind, entry: i.webkitGetAsEntry?.()?.fullPath ?? null, file: i.getAsFile()?.name ?? null }));
  window.dropped = true;
  const live = e.dataTransfer;
  setTimeout(() => { window.itemsLater = live.items.length; window.settled = true; });
});
window.events = [];
for (const type of ['change', 'input', 'cancel']) document.addEventListener(type, (e) => events.push(e.type + ':' + e.target.id), true);
</script>`;

let submitted = [];
const server = createServer((req, res) => {
  if (req.method === 'POST') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      submitted = [...Buffer.concat(chunks).toString('utf8').matchAll(/filename="([^"]*)"/g)].map((m) => m[1]);
      res.setHeader('content-type', 'text/html');
      res.end('ok');
    });
    return;
  }
  res.setHeader('content-type', 'text/html');
  res.end(PAGE);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
const log = (name, value) => console.log(`  ${name}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);

for (const name of engines) {
  const browser = await { chromium, firefox, webkit }[name].launch();
  console.log(`\n== ${name} ${browser.version()}`);
  const page = await browser.newPage();
  await page.goto(url);

  // Choosing
  await page.locator('#folder').setInputFiles(project);
  const chosen = await page.evaluate(() => [...document.getElementById('folder').files].map((f) => f.webkitRelativePath));
  log('chosen, without the photos', chosen.filter((p) => !p.includes('/photos/')).sort());
  log('chosen, count', chosen.length);
  log('events', await page.evaluate(() => events));
  log('files still readable after value = ""', await page.evaluate(async () => {
    const input = document.getElementById('folder');
    const files = [...input.files];
    input.value = '';
    return `${input.files.length} in the input, read "${await files.find((f) => f.name === 'a.job').text()}"`;
  }));
  log('webkitdirectory in input / webkitGetAsEntry', await page.evaluate(() => ['webkitdirectory' in document.createElement('input'), typeof DataTransferItem.prototype.webkitGetAsEntry]));

  // A drop made in script, as a Playwright e2e would do it
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.items.add(new File(['x'], 'made-up.txt'));
    data.items.add('text', 'text/plain');
    zone.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
  });
  await page.waitForFunction(() => window.settled);
  log('made-up drop', await page.evaluate(() => kinds));

  // What a form submits: one plain file first, so that a failure can be told apart from one of folders
  for (const [what, id, files] of [['a plain file', '#files', join(work, 'loose.job')], ['a folder', '#folder', join(project, 'a Files')]]) {
    const form = await browser.newPage();
    submitted = [];
    try {
      await form.goto(url);
      await form.locator(id).setInputFiles(files);
      await form.evaluate(() => document.getElementById('form').submit());
      await form.waitForURL('**/submit', { timeout: 10000 });
      log(`submitted, ${what}`, submitted);
    } catch (error) { log(`submitted, ${what}`, `FAILED: ${error.message.split('\n')[0]}`); }
    await form.close().catch(() => {});
  }

  if (name === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const drop = async (files) => {
      await page.goto(url);
      const data = { items: [], files, dragOperationsMask: 1 };
      for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp.send('Input.dispatchDragEvent', { type, x: 100, y: 100, data });
      await page.waitForFunction(() => window.settled);
    };
    const read = (parallel) => page.evaluate(async (p) => {
      const out = [], bad = [];
      sizes = [];
      const start = performance.now();
      await Promise.all(entries.map((e) => walk(e, out, bad, p)));
      return { ms: Math.round(performance.now() - start), out: out.map(({ path, rel, size }) => ({ path, rel, size })), bad, sizes };
    }, parallel);

    await drop([project, join(work, 'loose.job')]);
    log('real drop, dataTransfer.files', await page.evaluate(() => flat));
    log('real drop, items', await page.evaluate(() => kinds));
    log('items left after the handler', await page.evaluate(() => itemsLater));
    const real = await read(false);
    const paths = real.out.map((f) => f.path);
    log('batches', real.sizes);
    log('webkitRelativePath of dropped files', [...new Set(real.out.map((f) => f.rel))]);
    log('loose file fullPath', paths.filter((p) => p.includes('loose')));
    const mine = new Set(paths.map((p) => p.slice(1)));
    log('chosen but not dropped', chosen.filter((p) => !mine.has(p)));
    log('dropped but not chosen', [...mine].filter((p) => !chosen.includes(p)));
    log('two readEntries at once on one reader', await page.evaluate(async () => {
      const reader = entries[0].createReader();
      const both = await Promise.allSettled([readAll(reader), readAll(reader)]);
      return both.map((r) => (r.status === 'fulfilled' ? r.value.length : r.reason.name));
    }));

    for (const parallel of [false, true]) {
      await drop([big]);
      const { ms, out } = await read(parallel);
      log(`5000 files, ${parallel ? 'parallel' : 'one at a time'}`, `${out.length} in ${ms} ms`);
    }

    // Gone between the drop and the read
    put('gone', 'kept.txt');
    put('gone', 'removed.txt');
    put('gone', 'sub', 'x.txt');
    await drop([join(work, 'gone')]);
    await page.evaluate(async () => { window.children = await readAll(entries[0].createReader()); });
    rmSync(join(work, 'gone', 'removed.txt'));
    rmSync(join(work, 'gone', 'sub'), { recursive: true });
    log('removed before reading', await page.evaluate(async () => {
      const out = [], bad = [];
      for (const e of children) await walk(e, out, bad, false);
      return { read: out.map((f) => f.path), bad };
    }));
    rmSync(join(work, 'gone'), { recursive: true });

    // A path over 260 characters, and a file of 3 GB that must not be read
    const long = Array.from({ length: 8 }, (_, i) => 'n'.repeat(40) + i);
    put('odd', ...long, 'deep.txt');
    const fd = openSync(join(work, 'odd', 'huge.rwcx'), 'w');
    ftruncateSync(fd, 3 * 2 ** 30);
    closeSync(fd);
    await drop([join(work, 'odd')]);
    const odd = await read(true);
    log('long path and 3 GB', { ms: odd.ms, read: odd.out.map((f) => [f.path.length, f.size]), bad: odd.bad.map((b) => [b.path.length, b.error]) });
    log('chosen, long path', await (async () => {
      await page.locator('#folder').setInputFiles(join(work, 'odd'));
      return page.evaluate(() => [...document.getElementById('folder').files].map((f) => [f.webkitRelativePath.length, f.size]));
    })());
    rmSync(join(work, 'odd'), { recursive: true });
  }
  await browser.close();
}
server.close();
