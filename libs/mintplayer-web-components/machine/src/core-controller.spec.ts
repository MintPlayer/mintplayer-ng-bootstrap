import { html, LitElement } from 'lit';
import { defineCore, type CoreBag } from '@mintplayer/ui-core/component';
import { CoreController } from './core-controller';

/** A core that counts its attaches and tear-downs. */
const lifecycle = { attaches: 0, disposals: 0 };
const countingCore = defineCore<Record<string, never>, { n: number }, CoreBag>({
  state: () => ({ n: 0 }),
  view: () => ({}),
  attach: () => {
    lifecycle.attaches += 1;
    return () => {
      lifecycle.disposals += 1;
    };
  },
});

class CountingElement extends LitElement {
  readonly core = new CoreController(this, countingCore, { inputs: () => ({}), idPrefix: 'counting' });
  protected override createRenderRoot(): HTMLElement {
    return this;
  }
  protected override render() {
    return html`<div></div>`;
  }
}
customElements.define('core-controller-counting', CountingElement);

describe('CoreController (#498: an attach lives until it is torn down)', () => {
  beforeEach(() => {
    lifecycle.attaches = 0;
    lifecycle.disposals = 0;
  });
  afterEach(() => document.body.replaceChildren());

  it('does not attach a removed element again from an update that was still pending', async () => {
    const el = document.body.appendChild(document.createElement('core-controller-counting')) as CountingElement;
    await el.updateComplete;
    await el.updateComplete;
    expect(lifecycle).toEqual({ attaches: 1, disposals: 0 });

    el.requestUpdate(); // pending when the element goes
    el.remove();
    await el.updateComplete;

    expect(lifecycle).toEqual({ attaches: 1, disposals: 1 });
  });

  it('attaches again once the element is back in the document (a moved element)', async () => {
    const el = document.body.appendChild(document.createElement('core-controller-counting')) as CountingElement;
    await el.updateComplete;
    await el.updateComplete;

    document.body.appendChild(document.createElement('div')).append(el);
    await el.updateComplete;
    await el.updateComplete;

    expect(lifecycle).toEqual({ attaches: 2, disposals: 1 });
  });
});
