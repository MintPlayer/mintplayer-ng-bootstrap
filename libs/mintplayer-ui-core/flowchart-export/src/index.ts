import { findBlock, plainBlock, textBox, type FlowBlock, type FlowEditor, type FlowNode } from '@mintplayer/ui-core/flowchart';
import { Colors, SvgText, svgText, Tone } from './generated/svg';

export interface FlowExportOptions {
  /** Where the theme's colours and the font are read; default the page's body. Give the chart's element for a theme of its own. */
  readonly host?: Element;
  /** Px round the chart; default 24. */
  readonly padding?: number;
  /** Default the page's background; `null` for none. */
  readonly background?: string | null;
  /**
   * An app's own drawing of a block, as XHTML that stands on its own: its styles inline, its images as `data:` URLs. It becomes a
   * `foreignObject`, which browsers show and most drawing programs don't. Don't position anything in it: WebKit puts it in the
   * wrong place. Null for the block's text.
   */
  readonly content?: (block: FlowBlock) => string | null;
  /** `@font-face` rules with `data:` URLs. A picture can't reach the page's fonts, so without this a web font falls back. */
  readonly css?: string;
}

/** The colours as the page has them now, dark mode included. */
function look(host: Element, options: FlowExportOptions) {
  const doc = host.ownerDocument;
  const view = doc.defaultView!;
  // A probe, so that `var()`, `light-dark()` and `color-mix()` come back as plain colours.
  const probe = doc.createElement('span');
  probe.hidden = true;
  host.append(probe);
  const color = (value: string) => {
    probe.style.color = '';
    probe.style.color = value;
    return view.getComputedStyle(probe).color;
  };
  const style = view.getComputedStyle(host);
  const tone = (name: string) => new Tone(color(`var(--bs-${name}-bg-subtle)`), color(`var(--bs-${name})`), color(`var(--bs-${name}-text-emphasis)`));
  const tones = Object.fromEntries(['primary', 'secondary', 'success', 'danger', 'warning', 'info'].map((name) => [name, tone(name)]));
  const body = color('var(--bs-body-bg, white)');
  const line = color('color-mix(in srgb, var(--bs-body-color, black) 70%, var(--bs-body-bg, white))');
  const colors = new Colors(
    options.background === null ? '' : options.background ?? body,
    color('var(--bs-body-color, black)'),
    line,
    body,
    line,
    color('var(--bs-border-color, silver)'),
    color('var(--bs-tertiary-bg, whitesmoke)'),
  );
  probe.remove();
  return { tones, colors, font: style.fontFamily };
}

const SIZE = 14;
const LINE = 18;

/** Breaks a text as the page does: at spaces, and within a word only when it is too long by itself. */
function breaker(doc: Document, font: string) {
  const ctx = doc.createElement('canvas').getContext('2d');
  if (ctx) ctx.font = `${SIZE}px ${font}`;
  const width = (text: string) => ctx?.measureText(text).width ?? text.length * SIZE * 0.55;
  return (node: FlowNode): string[] => {
    const room = textBox(node.shape, node.rect.width, node.rect.height).width;
    return node.text.split('\n').flatMap((paragraph) => {
      const lines: string[] = [];
      let line = '';
      paragraph.split(/\s+/).forEach((word) => {
        const longer = line ? `${line} ${word}` : word;
        if (width(longer) <= room) {
          line = longer;
          return;
        }
        if (line) lines.push(line);
        line = '';
        [...word].forEach((letter) => {
          if (line && width(line + letter) > room) {
            lines.push(line);
            line = '';
          }
          line += letter;
        });
      });
      return [...lines, line];
    });
  };
}

/** The open level of a chart as SVG text, with colours and font as on the page. All of it, also what is outside the window. */
export function toSvg(editor: FlowEditor, options: FlowExportOptions = {}): string {
  const host = options.host ?? document.body;
  const { tones, colors, font } = look(host, options);
  const level = editor.level;
  const content = (node: FlowNode) => {
    const block = options.content && !node.folded ? findBlock(level, node.id) : null;
    const own = block ? options.content!(plainBlock(block)) : null;
    return own ? `<div xmlns="http://www.w3.org/1999/xhtml">${own}</div>` : '';
  };
  return svgText(editor.scene, colors, new SvgText(font, SIZE, LINE), (name) => tones[name] ?? null, breaker(host.ownerDocument, font), content, options.padding ?? 24, options.css ?? '');
}

/** Browsers refuse a canvas beyond this (measured: 16,384 × 16,384 works in Chromium, Firefox and WebKit). */
const LARGEST = 16_384;

/** The chart as a PNG. `scale`: pixels for one px, default 2; less when the picture would be too large for a canvas. */
export async function toPng(editor: FlowEditor, options: FlowExportOptions & { scale?: number } = {}): Promise<Blob> {
  const svg = toSvg(editor, options);
  const image = new Image();
  // `data:` and not `blob:`: from a blob, Chromium and WebKit taint the canvas as soon as there is HTML in it.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const scale = Math.min(options.scale ?? 2, LARGEST / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(image.width * scale));
  canvas.height = Math.max(1, Math.floor(image.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser gives no canvas.');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), 'image/png'));
}

/**
 * Prints the whole chart on one page, in light colours. The browser's own Ctrl+P prints what is in the window: blocks outside it
 * aren't in the page.
 */
export async function printFlowChart(editor: FlowEditor, options: FlowExportOptions & { title?: string } = {}): Promise<void> {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;inset-inline-start:-9999px;width:800px;height:600px;border:0';
  document.body.append(frame);
  // The theme of paper: read from an element that says so.
  const light = document.createElement('div');
  light.setAttribute('data-bs-theme', 'light');
  light.hidden = true;
  (options.host ?? document.body).append(light);
  const svg = toSvg(editor, { background: null, ...options, host: light });
  light.remove();
  const page = frame.contentDocument!;
  page.title = options.title ?? document.title;
  const style = page.createElement('style');
  style.textContent = '@page{margin:12mm}html,body{margin:0;height:100%}svg{display:block;width:100%;height:100%}';
  page.head.append(style);
  page.body.append(page.importNode(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement, true));
  const view = frame.contentWindow!;
  // The dialog may return at once (Safari on iOS): the frame stays until it says it is done, and a while longer at most.
  const gone = () => setTimeout(() => frame.remove(), 1000);
  view.addEventListener('afterprint', gone, { once: true });
  setTimeout(() => frame.isConnected && frame.remove(), 120_000);
  view.focus();
  view.print();
}

/** Offers a file for download: `downloadFlowChart(await toPng(editor), 'chart.png')`. */
export function downloadFlowChart(content: Blob | string, name: string): void {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type: name.endsWith('.svg') ? 'image/svg+xml' : 'text/plain' }) : content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
