import { readPosition, relativePosition, savePosition } from './window-position';

describe('window placement', () => {
  const key = 'non-modal-window:test';
  const area = new DOMRect(8, 56, 800, 600);
  const dialog = new DOMRect(208, 256, 400, 200);
  afterEach(() => localStorage.removeItem(key));

  it('uses the default placement when no valid coordinates are available', () => {
    expect(readPosition(key, area, dialog)).toBeUndefined();
    for (const value of [
      'broken',
      'null',
      '{"x":1}',
      '{"x":"2","y":3}',
      '{"x":1e999,"y":0}',
      '{"unit":"relative","x":2,"y":0}',
    ]) {
      localStorage.setItem(key, value);
      expect(readPosition(key, area, dialog)).toBeUndefined();
    }
  });

  it('measures travel from the area origin after subtracting the window size', () => {
    expect(relativePosition(area, dialog)).toEqual({ x: 0.5, y: 0.5 });
    expect(relativePosition(area, new DOMRect(408, 456, 400, 200))).toEqual({ x: 1, y: 1 });
    expect(relativePosition(area, new DOMRect(-5, 800, 400, 200))).toEqual({ x: 0, y: 1 });
    expect(relativePosition(area, new DOMRect(108, 356, 400, 200))).toEqual({ x: 0.25, y: 0.75 });
  });

  it('keeps the previous coordinate when only one axis is movable', () => {
    const previous = { x: 1, y: 0.2 };
    expect(relativePosition(area, new DOMRect(8, 256, 800, 200), previous)).toEqual({
      x: 1,
      y: 0.5,
    });
    expect(relativePosition(area, new DOMRect(208, 56, 400, 600), previous)).toEqual({
      x: 0.5,
      y: 0.2,
    });
    expect(relativePosition(area, area)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('preserves fractional coordinates and edges across screen sizes', () => {
    savePosition(key, { x: 1, y: 0.25 });
    expect(readPosition(key, new DOMRect(8, 56, 980, 710), dialog)).toEqual({ x: 1, y: 0.25 });
    expect(readPosition(key, dialog, dialog)).toEqual({ x: 1, y: 0.25 });
  });

  it('converts the previous pixel format once using the current available space', () => {
    localStorage.setItem(key, '{"x":400,"y":100}');
    expect(readPosition(key, area, dialog)).toEqual({ x: 1, y: 0.25 });
    expect(readPosition(key, new DOMRect(8, 56, 1200, 1000), dialog)).toEqual({ x: 1, y: 0.25 });
  });
});
