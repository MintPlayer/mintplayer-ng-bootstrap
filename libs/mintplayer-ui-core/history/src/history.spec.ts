import { History } from './index';

describe('History', () => {
  it('gives back what was pushed, last first, and forgets the redos after a new push', () => {
    const h = new History<string>(200);
    h.push('a', '');
    h.push('b', '');
    expect([h.peekUndo(), h.canRedo]).toEqual([['b'], false]);
    h.undone();
    expect([h.peekUndo(), h.peekRedo()]).toEqual([['a'], ['b']]);
    h.push('c', '');
    expect([h.peekUndo(), h.canRedo]).toEqual([['c'], false]);
  });

  it('joins changes with one key into one step, last one first, until it is sealed', () => {
    const h = new History<string>(200);
    h.push('left', 'move');
    h.push('left again', 'move');
    expect(h.peekUndo()).toEqual(['left again', 'left']);
    h.undone();
    expect(h.peekRedo()).toEqual(['left', 'left again']);
    h.redone();
    h.seal();
    h.push('later', 'move');
    expect(h.peekUndo()).toEqual(['later']);
  });

  it('keeps no more steps than its limit', () => {
    const h = new History<number>(3);
    [1, 2, 3, 4].forEach((n) => h.push(n, ''));
    [1, 2, 3].forEach(() => h.undone());
    expect(h.canUndo).toBe(false);
  });
});
