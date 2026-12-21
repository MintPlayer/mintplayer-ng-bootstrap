// Two browse buttons over one stretched input (#517 S4), with the component's own rules.
//   node docs/prd/spikes/issue-517/probe-zone.mjs [engines=chromium,firefox,webkit]
import { chromium, firefox, webkit } from 'playwright';

const PAGE = `<!doctype html><meta charset="utf-8"><style>
body{margin:20px}.dropzone{position:relative;z-index:1;text-align:center;padding:3rem;border:1px solid}
.dropzone-input{position:absolute;inset:0;width:100%;height:100%;opacity:0;z-index:2}
.btn{position:relative;z-index:5;display:inline-block;padding:6px 12px;border:1px solid}
.dropzone-folder-input{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;clip-path:inset(50%)}
.dropzone:has(> .dropzone-input:focus-visible) > .browse-files,
.dropzone:has(> .dropzone-folder-input:focus-visible) > .browse-folder{outline:2px solid blue;outline-offset:2px}
</style><button id="before">before</button>
<div class="dropzone"><input type="file" id="a" class="dropzone-input" multiple aria-label="Choose files">
<input type="file" id="b" class="dropzone-folder-input" webkitdirectory aria-label="Choose a folder">
<span>Drop</span><br><label class="btn browse-files" for="a">Browse for files</label> <label class="btn browse-folder" for="b">Browse for a folder</label></div>
<script>window.clicked=[];document.addEventListener('click',(e)=>{if(e.target.type==='file'){clicked.push(e.target.id);e.preventDefault()}},true)</script>`;

for (const name of (process.argv[2] ?? 'chromium,firefox,webkit').split(',')) {
  const browser = await { chromium, firefox, webkit }[name].launch();
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const clicked = async (what, act) => {
    await page.evaluate(() => { clicked = []; });
    await act();
    return `${what} -> ${(await page.evaluate(() => clicked)).join() || 'nothing'}`;
  };
  const results = [
    await clicked('files button', () => page.locator('.browse-files').click()),
    await clicked('folder button', () => page.locator('.browse-folder').click()),
    await clicked('the zone itself', () => page.locator('.dropzone').click({ position: { x: 8, y: 8 } })),
  ];
  await page.locator('#before').focus();
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Tab');
    results.push(await page.evaluate(() => `Tab: ${document.activeElement.id}, outlined: ${[...document.querySelectorAll('.btn')].filter((b) => getComputedStyle(b).outlineStyle === 'solid').map((b) => b.textContent)}`));
  }
  console.log(`== ${name}\n  ${results.join('\n  ')}`);
  await browser.close();
}
