import { dragOffset, readPosition, savePosition } from './window-position';

describe('window placement', () => {
  const key = 'non-modal-window:test';
  afterEach(() => localStorage.removeItem(key));

  it('uses the default placement when no valid coordinates are available', () => {
    expect(readPosition(key)).toBeUndefined();
    for (const value of ['broken', 'null', '{"x":1}', '{"x":"2","y":3}', '{"x":1e999,"y":0}']) {
      localStorage.setItem(key, value);
      expect(readPosition(key)).toBeUndefined();
    }
  });

  it('preserves zero and fractional coordinates locally', () => {
    savePosition(key, { x: 0, y: 82.5 });
    expect(readPosition(key)).toEqual({ x: 0, y: 82.5 });
  });

  it('restores from the available area origin and clamps to the new bounds', () => {
    const area = new DOMRect(8, 56, 800, 600);
    const dialog = new DOMRect(208, 256, 400, 200);
    expect(dragOffset({ x: 40, y: 60 }, area, dialog)).toEqual({ x: -160, y: -140 });
    expect(dragOffset({ x: 970, y: -25 }, area, dialog)).toEqual({ x: 200, y: -200 });
  });
});
