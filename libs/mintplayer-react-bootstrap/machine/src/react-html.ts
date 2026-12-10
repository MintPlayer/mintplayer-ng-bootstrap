/**
 * The `dangerouslySetInnerHTML` value of a template's `v-html` (#481 D10).
 *
 * React 19 compares that prop by identity and rewrites `innerHTML` whenever the
 * object differs. The emitter used to write a fresh `{ __html }` on every
 * render, so every icon of the file manager was rebuilt on every render, and a
 * double click on one never fired: the node pressed was gone before the
 * release. One frozen object per string keeps the node across renders.
 *
 * The cache is bounded and drops its oldest string first; a string it has
 * dropped only costs one rewrite.
 */
const LIMIT = 512;
const cache = new Map<string, Readonly<{ __html: string }>>();

export function reactHtml(html: string | null | undefined): Readonly<{ __html: string }> {
  const key = html ?? '';
  const hit = cache.get(key);
  if (hit) return hit;
  const value = Object.freeze({ __html: key });
  cache.set(key, value);
  if (cache.size > LIMIT) cache.delete(cache.keys().next().value as string);
  return value;
}
