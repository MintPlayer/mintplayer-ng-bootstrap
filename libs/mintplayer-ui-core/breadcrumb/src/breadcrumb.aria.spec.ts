import { describe, expect, it } from 'vitest';
import { connectBreadcrumb, connectBreadcrumbItem } from './breadcrumb.core';
import { breadcrumbScopedStyles } from './styles/breadcrumb.scoped.styles';

describe('breadcrumb', () => {
  it('names its nav landmark, and a consumer aria-label wins', () => {
    expect(connectBreadcrumb({ label: 'Kruimelpad' }).nav['aria-label']).toBe('Kruimelpad');
    expect(connectBreadcrumb({ label: 'Breadcrumb' }, 'Location').nav['aria-label']).toBe('Location');
    expect(connectBreadcrumb({ label: 'Breadcrumb' }).list['class']).toBe('breadcrumb');
  });

  it('marks only the active item as the current page', () => {
    expect(connectBreadcrumbItem({ active: false })).toEqual({ class: 'breadcrumb-item', role: 'listitem', 'aria-current': null });
    expect(connectBreadcrumbItem({ active: true })).toEqual({ class: 'breadcrumb-item active', role: 'listitem', 'aria-current': 'page' });
  });

  // #481 Q9: the divider is decoration; a screen reader read "/" (or a consumer's glyph) between the crumbs.
  it('keeps every divider from assistive technology, whatever glyph the variable holds', () => {
    const sheet = breadcrumbScopedStyles.replace(/\s+/g, ' ');
    expect(sheet).toContain('content: var(--bs-breadcrumb-divider, "/") / ""');
    // The variable stays the consumer's (the glyph only): the breadcrumb never sets it.
    expect(sheet).not.toMatch(/--bs-breadcrumb-divider\s*:/);
  });
});
