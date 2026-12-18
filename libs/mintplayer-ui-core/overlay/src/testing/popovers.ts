import { onTestFinished, vi } from 'vitest';

/**
 * Popovers for jsdom, which has none (27: `showPopover` is undefined, and `:popover-open` matches nothing). Returns
 * what is open, in the order of the top layer. Like a browser, it closes a popover that loses its attribute or its
 * place in the document. It fires no events, and undoes itself when the test is over.
 */
export function stubPopovers(doc: Document = document): () => Element[] {
  const SELECTOR = ':popover-open';
  const open = new Set<Element>();
  const proto = HTMLElement.prototype;
  const own = { showPopover: proto.showPopover, hidePopover: proto.hidePopover, togglePopover: proto.togglePopover };

  const removals = new MutationObserver((records) => close(records));
  const close = (records: readonly MutationRecord[]) =>
    records
      .flatMap((record) => [...record.removedNodes])
      .forEach((node) => [...open].filter((el) => node.contains(el)).forEach((el) => open.delete(el)));
  const shown = () => {
    close(removals.takeRecords());
    return [...open];
  };
  removals.observe(doc, { subtree: true, childList: true });

  Object.assign(proto, {
    showPopover(this: HTMLElement) {
      if (!this.isConnected || !this.hasAttribute('popover') || shown().includes(this)) throw new DOMException('not a closed popover', 'InvalidStateError');
      open.add(this);
    },
    hidePopover(this: HTMLElement) {
      if (!this.hasAttribute('popover')) throw new DOMException('not a popover', 'NotSupportedError');
      open.delete(this);
    },
    togglePopover(this: HTMLElement, force?: boolean) {
      const wanted = force ?? !shown().includes(this);
      if (wanted && !shown().includes(this)) this.showPopover();
      if (!wanted) this.hidePopover();
      return wanted;
    },
  });

  const { matches, removeAttribute } = Element.prototype;
  const query = doc.querySelector.bind(doc);
  const spies = [
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
      return selector === SELECTOR ? shown().includes(this) : matches.call(this, selector);
    }),
    vi.spyOn(Element.prototype, 'removeAttribute').mockImplementation(function (this: Element, name: string) {
      if (name === 'popover') open.delete(this);
      removeAttribute.call(this, name);
    }),
    vi.spyOn(doc, 'querySelector').mockImplementation((selector: string) => (selector === SELECTOR ? (shown()[0] ?? null) : query(selector))),
  ];

  onTestFinished(() => {
    removals.disconnect();
    spies.forEach((spy) => spy.mockRestore());
    Object.entries(own).forEach(([name, value]) =>
      value ? Object.assign(proto, { [name]: value }) : delete (proto as unknown as Record<string, unknown>)[name],
    );
  });
  return shown;
}
