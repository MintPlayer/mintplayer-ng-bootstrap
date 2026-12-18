import { defineCore, type CoreBag } from '@mintplayer/ui-core/component';
import { dismissStack, showBeside, type BesidePopover } from '@mintplayer/ui-core/overlay';
import { computeOverflowIds, computeOverflowOrder, observeOverflow } from '@mintplayer/ui-core/overflow';
import { hydratedAttr } from '@mintplayer/ui-core/store';
import { isClosingActivation } from './overflow-activation';

/**
 * A priority navigation (#458 M7): a horizontal strip that keeps as many items visible as fit and
 * moves the rest, least important first, into a "More" disclosure.
 *
 *   <nav class="priority-nav" aria-label=<label> data-priority-nav=<id>>
 *     [JS: <div class="priority-nav-measure-wrapper" aria-hidden="true" inert> every item, measured </div>]
 *     <div class="priority-nav-strip">
 *       <span class="priority-nav-item [priority-nav-hidden]"> item </span> …
 *       <span class="priority-nav-more-slot">
 *         <button aria-controls=<id>-overflow [JS: aria-expanded] [no JS: popovertarget=<id>-overflow]>More ▾</button>
 *       </span>
 *     </div>
 *     <div id=<id>-overflow popover class="priority-nav-overflow [priority-nav-overflow-open]"> the same items </div>
 *   </nav>
 *
 * The items are data (`items`); the consumer renders each one through the `itemTemplate` slot,
 * which every front renders once per place (measure strip, strip, overflow), or gets a plain link
 * from the item's `label` and `href`. A LOWER `priority` is more important; an item without one
 * overflows first. The overflow is measured: every item's width in an inert measure strip, the
 * strip's width and gap, the More toggle's width. `collapseAt` moves everything into More below a
 * breakpoint.
 *
 * The overflow is a disclosure (APG disclosure navigation), not a menu: activating a link or a
 * button in it closes it and gives focus back to More; Escape and a click outside close it too.
 * It opens in the top layer (#512), under the nav's end or over it, as high as the room there, so
 * no container of the nav cuts it off.
 *
 * No-JS tier 1: the panel is a native popover and More its button (`popovertarget`), so the
 * browser opens, closes and announces it; items hide below their `hideBelow` breakpoint through
 * media queries and show in the panel instead. Once hydrated the core does the opening.
 */
export type PriorityNavBreakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';

export interface PriorityNavItem {
  /** Identifies the item across renders; also the measure strip's handle on it. */
  key: string | number;
  /** Lower is more important; null (or absent) overflows first. */
  priority?: number | null;
  /** Without JS, the item moves into the overflow below this breakpoint. */
  hideBelow?: PriorityNavBreakpoint | null;
  /** The default rendering's text (when no `itemTemplate` is given). */
  label?: string;
  /** The default rendering's link. */
  href?: string;
  /** Anything else the consumer's template needs. */
  [data: string]: unknown;
}

export interface PriorityNavInputs {
  items: readonly PriorityNavItem[];
  moreLabel: string;
  /** Below this breakpoint every item is in the overflow. */
  collapseAt: PriorityNavBreakpoint | null;
  /** Which end of the strip overflows first among items of equal priority. */
  overflowFrom: 'start' | 'end';
  /** Hides the More toggle while nothing overflows. */
  hideEmptyMore: boolean;
  /** Names the navigation landmark; a consumer `aria-label` wins. */
  label: string;
}

export interface PriorityNavState {
  /** Keys (as strings) of the items in the overflow. */
  overflowing: readonly string[];
  open: boolean;
  /** The More toggle's measured width, for the host's min-width. */
  moreWidth: number | null;
}

export interface PriorityNavRow {
  key: string;
  item: PriorityNavItem;
  measure: CoreBag;
  inline: CoreBag;
  overflow: CoreBag;
  /** The default rendering: a plain link. */
  link: CoreBag;
  /** The default link's target. */
  href: string | undefined;
}

export interface PriorityNavView {
  root: CoreBag;
  css: string | null;
  cssName: string;
  measure: CoreBag | null;
  strip: CoreBag;
  rows: PriorityNavRow[];
  moreSlot: CoreBag;
  more: CoreBag;
  open: boolean;
  moreLabel: string;
  overflow: CoreBag;
}

const ROOT_ATTR = 'data-priority-nav';
/** Marks a measured item; its value is the item's key. */
export const PRIORITY_NAV_MEASURE_ATTR = 'data-priority-measure';
const STRIP_ATTR = 'data-priority-strip';
const MORE_SLOT_ATTR = 'data-priority-more';
const MORE_ATTR = 'data-priority-toggle';
const OVERFLOW_ATTR = 'data-priority-overflow';
const HIDDEN_CLASS = 'priority-nav-hidden';
/** Between the nav and its panel. */
const PANEL_GAP = 2;

export const PRIORITY_NAV_BREAKPOINTS: Record<PriorityNavBreakpoint, number> = {
  xs: 0, sm: 576, md: 768, lg: 992, xl: 1200, xxl: 1400,
};

const keyOf = (item: PriorityNavItem) => String(item.key);

/** The host's min-width: never below the More toggle, so a shrink-wrapped nav can still collapse. */
export function moreWidthCss(id: string, width: number | null): string | null {
  return width === null ? null : `[${ROOT_ATTR}="${id}"]{--priority-nav-more-width:${width}px}`;
}

export function connectPriorityNav(
  inputs: PriorityNavInputs,
  state: PriorityNavState,
  id: string,
  hydrated: boolean,
  consumerLabel: string | null = null,
): PriorityNavView {
  const items = inputs.items ?? [];
  const overflowing = new Set(hydrated ? state.overflowing : []);
  const overflowId = `${id}-overflow`;
  const open = hydrated && state.open;
  const showMore = !hydrated || !inputs.hideEmptyMore || overflowing.size > 0;
  const fullyCollapsed = items.length > 0 && overflowing.size === items.length;
  return {
    root: {
      class: hydrated ? 'priority-nav' : 'priority-nav noscript',
      'aria-label': consumerLabel ?? inputs.label,
      [ROOT_ATTR]: id,
      ...hydratedAttr(hydrated),
    },
    css: hydrated && items.length ? moreWidthCss(id, state.moreWidth) : null,
    cssName: `priority-nav-${id}`,
    // Inert, not just aria-hidden: the copies' links must be unreachable by Tab too. Measuring
    // needs geometry, which inert keeps (display:none would zero every width).
    // `true`, not '': React drops a boolean attribute given an empty string.
    measure: hydrated ? { class: 'priority-nav-measure-wrapper', 'aria-hidden': 'true', inert: true } : null,
    strip: { class: 'priority-nav-strip', [STRIP_ATTR]: '' },
    rows: items.map((item) => {
      const key = keyOf(item);
      const below = item.hideBelow ? ` priority-nav-item-hide-below-${item.hideBelow}` : '';
      const out = overflowing.has(key);
      return {
        key,
        item,
        measure: { class: 'priority-nav-measure-item', [PRIORITY_NAV_MEASURE_ATTR]: key },
        inline: { class: `priority-nav-item${below}${out ? ` ${HIDDEN_CLASS}` : ''}` },
        overflow: { class: `priority-nav-overflow-item${below}${hydrated && !out ? ' priority-nav-overflow-hidden' : ''}` },
        // href is a template binding: the bag setters refuse URL attributes.
        link: { class: 'priority-nav-link' },
        href: item.href,
      };
    }),
    // The slot is what gets measured: its box is the button's, padding and consumer CSS included.
    // With nothing to show it leaves the flow and turns invisible, but keeps its width.
    moreSlot: { class: `priority-nav-more-slot${showMore ? '' : ' priority-nav-more-slot-idle'}`, [MORE_SLOT_ATTR]: '' },
    // A disclosure: aria-expanded, no aria-haspopup (the overflow is a list, not a menu). Before hydration the
    // browser opens the panel and exposes its state itself; an aria-expanded written here would lie.
    more: {
      type: 'button',
      class: 'priority-nav-more-toggle',
      'aria-controls': overflowId,
      'aria-expanded': hydrated ? (open ? 'true' : 'false') : null,
      popovertarget: hydrated ? null : overflowId,
      [MORE_ATTR]: '',
    },
    open,
    moreLabel: inputs.moreLabel,
    overflow: {
      id: overflowId,
      popover: hydrated ? 'manual' : 'auto',
      class: `priority-nav-overflow${open ? ' priority-nav-overflow-open' : ''}${hydrated && fullyCollapsed ? ' priority-nav-overflow-align-start' : ''}`,
      [OVERFLOW_ATTR]: '',
    },
  };
}

type PriorityNavEvents = { overflowChange: PriorityNavItem[] };

export const priorityNavCore = defineCore<PriorityNavInputs, PriorityNavState, { view: PriorityNavView }, PriorityNavEvents>({
  state: () => ({ overflowing: [], open: false, moreWidth: null }),
  view: ({ inputs, state, id, hydrated, label }) => ({ view: connectPriorityNav(inputs, state, id, hydrated, label) }),
  attach: (api) => {
    const host = api.host;
    const doc = host.ownerDocument;
    const win = doc.defaultView;
    /** This nav's own element of a part, never a nested nav's. */
    const part = (attr: string) =>
      [...host.querySelectorAll<HTMLElement>(`[${attr}]`)].find((el) => el.closest(`[${ROOT_ATTR}]`) === host) ?? null;

    const measure = () => {
      const strip = part(STRIP_ATTR);
      if (!strip || !win) return;
      const inputs = api.inputs();
      const items = inputs.items ?? [];
      const slot = part(MORE_SLOT_ATTR);
      const moreWidth = slot ? slot.getBoundingClientRect().width : null;
      const style = win.getComputedStyle(strip);
      const gap = parseFloat(style.columnGap || style.gap || '0');
      const stripWidth = strip.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      const widths = new Map(
        [...host.querySelectorAll<HTMLElement>(`[${PRIORITY_NAV_MEASURE_ATTR}]`)]
          .filter((el) => el.closest(`[${ROOT_ATTR}]`) === host)
          .map((el) => [el.getAttribute(PRIORITY_NAV_MEASURE_ATTR) ?? '', el.getBoundingClientRect().width] as const),
      );
      const breakpoint = inputs.collapseAt ? PRIORITY_NAV_BREAKPOINTS[inputs.collapseAt] : null;
      const collapsed = breakpoint !== null && win.innerWidth > 0 && win.innerWidth < breakpoint;
      const order = computeOverflowOrder(items.map((item) => ({ key: keyOf(item), priority: item.priority ?? null })), inputs.overflowFrom === 'end')
        .map(({ key }) => key);
      const ids = collapsed
        ? new Set(items.map(keyOf))
        : computeOverflowIds({ stripWidth, moreWidth: moreWidth ?? 0, gap: Number.isFinite(gap) ? gap : 0, widths, order });
      const overflowing = items.map(keyOf).filter((key) => ids.has(key));
      const state = api.state();
      const changed = overflowing.length !== state.overflowing.length || overflowing.some((key, i) => key !== state.overflowing[i]);
      const focused = changed ? focusedItem() : null;
      if (changed || moreWidth !== state.moreWidth) api.setState({ overflowing, moreWidth });
      if (focused && !ids.has(keyOf(items[focused.row]))) followFocus(focused);
      // Nothing is left in the panel (#512 D8): More goes too, so it can't take the focus.
      if (state.open && overflowing.length === 0) setOpen(false, { returnFocus: false });
      // The nav's end edge moved along with its width, and the panel hangs from it.
      popover?.place();
      if (changed) api.emit('overflowChange', items.filter((item) => ids.has(keyOf(item))));
    };

    // Everything that can change a width: the host, the strip, the measured items (their row
    // grows with any of them) and the More slot.
    const unobserve = observeOverflow(host, {
      targets: () => [host, part(STRIP_ATTR), part(MORE_SLOT_ATTR), part(PRIORITY_NAV_MEASURE_ATTR)?.parentElement ?? null],
      measure,
    });

    /** The focus in the panel: which row, and which element of it, counted over the copy the slot rendered there. */
    interface FocusedItem { row: number; element: number }
    const elementsOf = (item: Element) => [item, ...item.querySelectorAll<HTMLElement>('*')];
    const focusedItem = (): FocusedItem | null => {
      const panel = part(OVERFLOW_ATTR);
      const active = doc.activeElement;
      const row = panel && active ? [...panel.children].findIndex((item) => item.contains(active)) : -1;
      return row < 0 ? null : { row, element: elementsOf(panel!.children[row]).indexOf(active!) };
    };
    let unfollow: (() => void) | null = null;
    /**
     * An item with the focus went back to the strip: the focus goes to the same element of the strip's copy, once the
     * front shows that copy. Not when the user has moved on in the meantime.
     */
    const followFocus = ({ row, element }: FocusedItem) => {
      const strip = part(STRIP_ATTR);
      unfollow?.();
      if (!strip || typeof MutationObserver === 'undefined') return;
      const observer = new MutationObserver(() => {
        const item = strip.children[row];
        if (!item || item.classList.contains(HIDDEN_CLASS)) return;
        unfollow?.();
        const active = doc.activeElement;
        if (active && active !== doc.body && !part(OVERFLOW_ATTR)?.contains(active)) return;
        (elementsOf(item)[element] as HTMLElement | undefined)?.focus({ preventScroll: true });
      });
      observer.observe(strip, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
      unfollow = () => {
        observer.disconnect();
        unfollow = null;
      };
    };

    let token: symbol | null = null;
    /** Null while closed, and where the browser has no popovers: there the sheet opens the panel in place. */
    let popover: BesidePopover | null = null;
    const setOpen = (open: boolean, { returnFocus = true } = {}) => {
      if (open === api.state().open) return;
      const panel = part(OVERFLOW_ATTR);
      const focusInPanel = returnFocus && !!panel && panel.contains(doc.activeElement);
      if (open) token = dismissStack.push('priority-nav');
      else if (token) {
        dismissStack.release(token);
        token = null;
      }
      api.setState({ open });
      popover?.hide();
      popover = open && panel
        ? showBeside(host, panel, {
            side: 'bottom',
            gap: PANEL_GAP,
            // With every item in the panel, More stands at the strip's start.
            align: () => (api.state().overflowing.length === (api.inputs().items ?? []).length ? 'start' : 'end'),
            // The nav moved in the document (a dock moves its panes) and the browser closed the panel (#512 D9).
            lost: () => setOpen(false),
          })
        : null;
      // Closing hides the panel: focus in it goes back to More (an action that already moved
      // focus elsewhere, a dialog it opened, keeps it).
      if (!open && focusInPanel) part(MORE_ATTR)?.focus();
    };

    const onClick = (event: MouseEvent) => {
      if (event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      const toggle = target?.closest(`[${MORE_ATTR}]`);
      if (toggle && toggle.closest(`[${ROOT_ATTR}]`) === host) return setOpen(!api.state().open);
      const panel = part(OVERFLOW_ATTR);
      if (api.state().open && panel && isClosingActivation(event.composedPath(), panel)) setOpen(false);
    };
    const onDocumentClick = (event: MouseEvent) => {
      if (event.button !== 0 || !api.state().open) return;
      if (!host.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !api.state().open || !token || !dismissStack.isTop(token)) return;
      setOpen(false);
    };
    host.addEventListener('click', onClick);
    doc.addEventListener('click', onDocumentClick);
    doc.addEventListener('keydown', onKeyDown);
    return () => {
      unobserve();
      unfollow?.();
      if (token) dismissStack.release(token);
      popover?.hide();
      // The panel's popover goes with this attach, so the state says closed (#498).
      if (api.state().open) api.setState({ open: false });
      host.removeEventListener('click', onClick);
      doc.removeEventListener('click', onDocumentClick);
      doc.removeEventListener('keydown', onKeyDown);
    };
  },
});
