/**
 * The consumer's object behind an item element, as the `sortable-item` directive declares it. A
 * getter, so a re-bound input is read at the moment of the move. Without one, the list's `list`
 * value is read by index when it is an array.
 */
const items = new WeakMap<Element, () => unknown>();

export function setSortableItem(element: Element, item: () => unknown): void {
  items.set(element, item);
}

export function clearSortableItem(element: Element): void {
  items.delete(element);
}

/** The declared item, or `undefined` when the element declares none. */
export function sortableItemOf(element: Element): { readonly item: unknown } | undefined {
  const read = items.get(element);
  return read ? { item: read() } : undefined;
}

const identities = new WeakMap<object, string>();
let next = 0;

/**
 * A framework key per item (#483 Q11): `trackBy`'s value, else the object's identity. Never written
 * into the DOM. A repeated primitive or `trackBy` value gets an occurrence suffix, so keys stay unique.
 */
export function sortableKeys<T>(items: readonly T[], trackBy?: ((item: T, index: number) => unknown) | null): string[] {
  const seen = new Map<string, number>();
  return items.map((item, index) => {
    const base = trackBy
      ? `t:${String(trackBy(item, index))}`
      : (typeof item === 'object' && item !== null) || typeof item === 'function'
        ? (identities.get(item as object) ?? (identities.set(item as object, `o${++next}`), identities.get(item as object) as string))
        : `${typeof item}:${String(item)}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count ? `${base}#${count}` : base;
  });
}

/** An item's name when no `itemLabel` is given: a string or number itself, else `label`, `name` or `title`. */
export function defaultItemLabel(item: unknown): string {
  if (typeof item === 'string' || typeof item === 'number') return String(item);
  if (item && typeof item === 'object') {
    const named = item as { label?: unknown; name?: unknown; title?: unknown };
    const label = named.label ?? named.name ?? named.title;
    if (typeof label === 'string' || typeof label === 'number') return String(label);
  }
  return '';
}
