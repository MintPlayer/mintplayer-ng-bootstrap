import { Area, clampZoom, covers, fitted, panned, PinchGesture, revealed, toContent, toScreen, View, wheelFactor, wheelPixels, windowOf, zoomedAt } from './index';

describe('pan-zoom', () => {
  it('goes from the screen to the content and back', () => {
    const v = new View(30, -20, 2);
    const p = toContent(v, 130, 80);
    expect([p.x, p.y]).toEqual([50, 50]);
    const s = toScreen(v, p.x, p.y);
    expect([s.x, s.y]).toEqual([130, 80]);
  });

  it('keeps the point under the pointer where it is, and the zoom within its limits', () => {
    const v = new View(10, 10, 1);
    const at = toContent(v, 200, 100);
    const next = zoomedAt(v, 3, 200, 100, 0.1, 4);
    expect([toScreen(next, at.x, at.y).x, toScreen(next, at.x, at.y).y]).toEqual([200, 100]);
    expect(zoomedAt(v, 50, 0, 0, 0.1, 4).zoom).toBe(4);
    expect(clampZoom(0.01, 0.1, 4)).toBe(0.1);
  });

  it('fits an area, centred, and never larger than allowed', () => {
    const v = fitted(new Area(0, 0, 100, 100), 1000, 500, 20, 0.1, 1);
    expect([v.zoom, v.x, v.y]).toEqual([1, 450, 200]);
    expect(fitted(new Area(0, 0, 2000, 100), 1040, 500, 20, 0.1, 1).zoom).toBe(0.5);
  });

  it('moves the view only as far as needed to show something', () => {
    const v = new View(0, 0, 1);
    const same = revealed(v, new Area(50, 50, 10, 10), 200, 200, 10);
    expect([same.x, same.y]).toEqual([0, 0]);
    expect(revealed(v, new Area(300, 50, 40, 10), 200, 200, 10).x).toBe(-150);
    expect(panned(v, 5, 6).y).toBe(6);
  });

  it('knows whether what is drawn covers the window', () => {
    const w = windowOf(new View(0, 0, 0.5), 100, 100, 0);
    expect([w.width, covers(new Area(0, 0, 200, 200), w), covers(new Area(0, 0, 199, 200), w)]).toEqual([200, true, false]);
  });

  it('reads a wheel in px, whatever unit it comes in, and clamps the zoom of one event', () => {
    expect(wheelPixels({ deltaX: 0, deltaY: 2, deltaMode: 1 }, 500)).toEqual({ x: 0, y: 32 });
    expect(wheelPixels({ deltaX: 1, deltaY: 0, deltaMode: 2 }, 0).x).toBe(400);
    expect(wheelFactor({ deltaX: 0, deltaY: 1000, deltaMode: 0 }, 500)).toBeCloseTo(Math.exp(-0.5));
  });

  it('turns two fingers into zoom and pan, and one finger into nothing', () => {
    const p = new PinchGesture();
    p.down(1, 0, 0);
    expect(p.move(1, 5, 5)).toBeNull();
    p.down(1, 0, 0);
    p.down(2, 100, 0);
    expect(p.move(2, 200, 0)).toEqual({ scale: 2, x: 100, y: 0, dx: 50, dy: 0 });
    expect(p.move(3, 0, 0)).toBeNull();
    p.up(1);
    expect([p.pinching, p.count, p.has(2)]).toEqual([false, 1, true]);
    p.clear();
    expect(p.count).toBe(0);
  });
});
