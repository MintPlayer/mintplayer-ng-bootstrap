import { act } from 'react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { BsCodeSnippet } from '@mintplayer/react-bootstrap/code-snippet';
import { BsFileManager } from '@mintplayer/react-bootstrap/file-manager';
import { BsPhoneInput } from '@mintplayer/react-bootstrap/phone-input';
import { BsTreeview } from '@mintplayer/react-bootstrap/treeview';
import { render } from './harness';

/**
 * #481 D10 (test rule T4): markup a template renders with `v-html` survives a
 * render that does not change it. The React emitter wrote
 * `dangerouslySetInnerHTML={{ __html }}`, a new object every render, and React
 * 19 rewrites `innerHTML` whenever that object changes. So the file manager
 * rebuilt every icon on every render, and a double click on a folder card's
 * icon never fired: the node pressed was gone before the release.
 *
 * One spec per component that renders `v-html`. Each finds the markup's first
 * node, re-renders with a change elsewhere, and expects the same node.
 */

/** Lets the core's async work (a lazy chunk, highlighting) land. */
async function settle(until: () => boolean = () => true, tries = 120): Promise<void> {
  for (let i = 0; i < tries && !until(); i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
  }
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** The node `select` finds now, and after a render that only changes `className`. */
async function sameNodeAfterRender(element: (className: string) => React.ReactElement, select: (root: HTMLElement) => Node | null | undefined) {
  const container = await render(element('a'));
  await settle(() => !!select(container));
  const before = select(container);
  await render(element('b'));
  await settle();
  return { before, after: select(container) };
}

describe('React keeps the nodes a template renders with v-html (#481 D10, T4)', () => {
  it('the code snippet keeps its highlighted line', async () => {
    const { before, after } = await sameNodeAfterRender(
      (className) => <BsCodeSnippet className={className} code={'const answer = 42;'} language="typescript" />,
      // Not the plain text that stands there until the highlighter is loaded: that one is replaced.
      (root) => root.querySelector('.line-text > span'),
    );
    expect(before).toBeTruthy();
    expect(after).toBe(before);
  });

  it("the file manager keeps a folder card's icon", async () => {
    const nodes = [{ id: 'imports', parentId: null, name: 'Imports', type: 'folder' as const }];
    const { before, after } = await sameNodeAfterRender(
      (className) => <BsFileManager className={className} nodes={nodes} viewMode="icons" />,
      (root) => root.querySelector('.icon-card .file-icon')?.firstChild,
    );
    expect(before).toBeTruthy();
    expect(after).toBe(before);
  });

  it("the phone input keeps the selected country's flag", async () => {
    const { before, after } = await sameNodeAfterRender(
      (className) => <BsPhoneInput className={className} country="BE" />,
      (root) => root.querySelector('.flag')?.firstChild,
    );
    expect(before).toBeTruthy();
    expect(after).toBe(before);
  });

  it("the treeview keeps a node's icon", async () => {
    const items = [{ id: 'a', label: 'A', iconKey: 'folder' }];
    const iconResolver = () => '<svg viewBox="0 0 16 16"><path d="M0 0h16v16H0z"></path></svg>';
    const { before, after } = await sameNodeAfterRender(
      (className) => <BsTreeview className={className} items={items} iconResolver={iconResolver} />,
      (root) => root.querySelector('.treeview-icon')?.firstChild,
    );
    expect(before).toBeTruthy();
    expect(after).toBe(before);
  });
});
