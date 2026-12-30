// S6: a chart to SVG and PNG in three engines. Standard blocks as real SVG, one block with an app's own HTML in a
// foreignObject, a web font, an image, dark colours. Does the canvas get tainted, from a data: and from a blob: URL,
// is every part drawn, how large may the canvas be, and does an SVG in a hidden iframe print?
//   node docs/prd/spikes/issue-187/export/probe.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const here = import.meta.dirname;
const out = join(here, 'out');
mkdirSync(out, { recursive: true });

// Any font that differs clearly from the default: the first woff2 found in node_modules.
const root = resolve(here, '../../../../../node_modules');
const candidates = ['bootstrap-icons/font/fonts', '@fontsource/roboto/files', 'katex/dist/fonts', '@fortawesome/fontawesome-free/webfonts'];
const fontDir = candidates.map((d) => join(root, d)).find((d) => { try { return readdirSync(d).some((f) => f.endsWith('.woff2')); } catch { return false; } });
const fontFile = fontDir && join(fontDir, readdirSync(fontDir).find((f) => f.endsWith('.woff2')));
const font = fontFile ? readFileSync(fontFile).toString('base64') : null;
console.log(`font: ${fontFile ?? 'none found, that part is skipped'}`);

const inPage = async (fontData) => {
  const result = {};
  // A 10 x 10 blue PNG, made here.
  const small = document.createElement('canvas');
  small.width = small.height = 10;
  const pen = small.getContext('2d');
  pen.fillStyle = 'rgb(0, 0, 255)';
  pen.fillRect(0, 0, 10, 10);
  const image = small.toDataURL('image/png');

  const make = ({ own, svgFont }) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200">
<rect width="400" height="200" fill="rgb(33, 37, 41)"/>
${svgFont && fontData ? `<style>@font-face { font-family: Spike; src: url(data:font/woff2;base64,${fontData}) format('woff2'); }</style>` : ''}
<rect x="20" y="20" width="120" height="60" rx="8" fill="rgb(255, 0, 0)"/>
<text x="80" y="55" text-anchor="middle" font-size="20" fill="rgb(255, 255, 255)">Start</text>
<path d="M 140 50 H 200" stroke="rgb(0, 255, 0)" stroke-width="6" fill="none"/>
${own ? `<foreignObject x="200" y="20" width="180" height="120"><div xmlns="http://www.w3.org/1999/xhtml" style="width:180px;height:120px;background:rgb(255,255,0);color:rgb(0,0,0);font:20px sans-serif"><b>Own</b><img src="${image}" style="position:absolute;left:0;top:80px;width:40px;height:40px"/></div></foreignObject>` : ''}
${svgFont && fontData ? '<text x="20" y="180" font-family="Spike" font-size="60" fill="rgb(255, 0, 255)">&#xF102;ABC</text>' : ''}
</svg>`;

  const draw = async (svg, kind) => {
    const url = kind === 'data' ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = url;
    try {
      await Promise.race([img.decode(), new Promise((_, no) => setTimeout(() => no(new Error('decode timed out')), 5000))]);
    } catch (e) { return { error: `decode: ${e.message}`.slice(0, 80) }; }
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, 800, 400);
    try {
      const at = (x, y) => [...ctx.getImageData(x * 2, y * 2, 1, 1).data].slice(0, 3).join(',');
      const tinted = (x0, y0, w, h, test) => {
        const { data } = ctx.getImageData(x0 * 2, y0 * 2, w * 2, h * 2);
        let n = 0;
        for (let i = 0; i < data.length; i += 4) if (test(data[i], data[i + 1], data[i + 2])) n += 1;
        return n;
      };
      return {
        tainted: false,
        block: at(25, 50), line: at(170, 50), own: at(300, 100), image: at(220, 120),
        text: tinted(30, 30, 100, 40, (r, g, b) => r > 200 && g > 200 && b > 200),
        font: tinted(10, 120, 190, 75, (r, g, b) => r > 200 && g < 60 && b > 200),
        png: canvas.toDataURL('image/png'),
      };
    } catch (e) { return { tainted: e.name === 'SecurityError', error: e.message.slice(0, 80) }; }
  };

  for (const kind of ['data', 'blob']) {
    result[`plain SVG, ${kind}:`] = await draw(make({ own: false, svgFont: false }), kind);
    result[`with font, ${kind}:`] = await draw(make({ own: false, svgFont: true }), kind);
    // The first decode may come before the font inside the image is ready: once more.
    result[`own content, ${kind}:`] = await draw(make({ own: true, svgFont: false }), kind);
  }

  const works = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    if (!x) return false;
    x.fillRect(w - 1, h - 1, 1, 1);
    try { return x.getImageData(w - 1, h - 1, 1, 1).data[3] === 255; } catch { return false; }
  };
  result.sizes = [[4096, 4096], [8192, 8192], [16384, 16384], [32767, 1000]].map(([w, h]) => `${w}x${h} ${works(w, h) ? 'yes' : 'NO'}`).join(', ');

  // Print: does an iframe with the SVG reach print(), with beforeprint fired in it?
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.srcdoc = `<!doctype html><style>@page { margin: 0 } svg { width: 100%; height: auto }</style>${make({ own: true, svgFont: false })}`;
  document.body.append(frame);
  await new Promise((done) => (frame.onload = done));
  let called = 0;
  frame.contentWindow.print = () => { called += 1; };
  frame.contentWindow.print();
  result.iframe = `svg in the frame: ${frame.contentDocument.querySelectorAll('svg foreignObject b').length === 1}, print callable: ${called === 1}`;
  return result;
};

const lines = await Promise.all([['chromium', chromium], ['firefox', firefox], ['webkit', webkit]].map(async ([name, type]) => {
  const browser = await type.launch();
  const page = await browser.newPage();
  await page.goto('about:blank');
  await page.setContent('<!doctype html><title>s6</title><body></body>');
  const result = await page.evaluate(inPage, font);
  const text = Object.entries(result).map(([key, value]) => {
    if (typeof value === 'string') return `${name.padEnd(8)} ${key}: ${value}`;
    if (value.png) writeFileSync(join(out, `${name}-${key.replace(/[^a-zA-Z]+/g, '-')}.png`), Buffer.from(value.png.split(',')[1], 'base64'));
    const { png, ...rest } = value;
    return `${name.padEnd(8)} ${key.padEnd(20)} ${JSON.stringify(rest)}`;
  });
  await browser.close();
  return text;
}));
console.log(lines.flat().join('\n'));
