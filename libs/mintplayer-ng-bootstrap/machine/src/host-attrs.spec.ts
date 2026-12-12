import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { useHostAttrs } from './host-props';
import { MpPropsDirective, type PropBag } from './props.directive';

/**
 * A consumer's `aria-*`, `id` and `tabindex` reach the role-bearing inner node, also when they are
 * bound. Angular writes a bound attribute after the component is constructed, so a component drawn in
 * the browser (a re-rendered `@for` row, say) had a nameless list where the server's had a name (#483).
 */
@Component({
  selector: 'bs-forwarding',
  imports: [MpPropsDirective],
  template: `<ul [mpProps]="bag()" [mpHostAttrs]="hostAttrs"></ul>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ForwardingComponent {
  protected readonly hostAttrs = useHostAttrs();
  protected readonly bag = signal<PropBag>({ role: 'list' });
}

@Component({
  imports: [ForwardingComponent],
  template: `
    <bs-forwarding data-case="static" id="a" tabindex="-1" aria-label="Fixed"></bs-forwarding>
    @for (name of names(); track name) {
      <bs-forwarding data-case="bound" [attr.id]="'list-' + name" [attr.aria-label]="name" aria-describedby="help"></bs-forwarding>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {
  readonly names = signal(['Backlog']);
}

const render = () => {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  return { fixture, hosts: (kind: string) => [...root.querySelectorAll<HTMLElement>(`[data-case=${kind}]`)] };
};
const inner = (host: HTMLElement) => host.querySelector('ul')!;

describe('useHostAttrs', () => {
  it('forwards static attributes, moving id and tabindex', () => {
    const [host] = render().hosts('static');
    expect(inner(host).getAttribute('aria-label')).toBe('Fixed');
    expect(inner(host).id).toBe('a');
    expect(inner(host).getAttribute('tabindex')).toBe('-1');
    expect(host.hasAttribute('id')).toBe(false);
    expect(host.hasAttribute('tabindex')).toBe(false);
  });

  it('forwards bound attributes too, beside the static ones', () => {
    const [host] = render().hosts('bound');
    expect(inner(host).getAttribute('aria-label')).toBe('Backlog');
    expect(inner(host).getAttribute('aria-describedby')).toBe('help');
    expect(inner(host).id).toBe('list-Backlog');
    expect(host.hasAttribute('id')).toBe(false);
  });

  it('forwards them for a component that a later change draws', () => {
    const { fixture, hosts } = render();
    fixture.componentInstance.names.set(['Doing', 'Done']);
    fixture.detectChanges();
    expect(hosts('bound').map((host) => inner(host).getAttribute('aria-label'))).toEqual(['Doing', 'Done']);
  });
});
