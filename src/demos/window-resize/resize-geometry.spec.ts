import { describe, expect, it } from 'vitest';
import {
  cursorFor,
  expandToBounds,
  fitAlignedResize,
  keyDelta,
  resizeFrom,
  resolveResize,
  type ResizeConstraints,
  type ResizeResult,
} from './resize-geometry';

const start = { left: 100, top: 100, width: 320, height: 240 };
const constraints: ResizeConstraints = {
  bounds: { left: 12, top: 12, width: 776, height: 576 },
  axes: 'both',
  minWidth: 224,
  minHeight: 160,
};

describe('expanding to window boundaries', () => {
  const bounds = { left: 0, top: 0, width: 800, height: 600 };

  it('moves only the selected edges', () => {
    expect(expandToBounds(start, 'right', bounds)).toEqual({ ...start, width: 700 });
    expect(expandToBounds(start, 'top-left', bounds)).toEqual({
      left: 0,
      top: 0,
      width: 420,
      height: 340,
    });
  });

  it('expands both edges of each selected axis', () => {
    expect(expandToBounds(start, 'height', bounds)).toEqual({
      ...start,
      top: 0,
      height: 600,
    });
    expect(expandToBounds(start, 'both', bounds)).toEqual(bounds);
  });
});

describe('resizeFrom', () => {
  it('keeps the aspect ratio when dragging a side or corner', () => {
    const initial = { ...start, width: 360, height: 240 };
    const proportional = { ...constraints, aspectRatio: 1.5 };
    expect(resizeFrom(initial, 'right', 30, 0, proportional)).toEqual({
      ...initial,
      top: 90,
      width: 390,
      height: 260,
    });
    expect(resizeFrom(initial, 'bottom', 0, 20, proportional)).toEqual({
      ...initial,
      left: 85,
      width: 390,
      height: 260,
    });
    expect(resizeFrom(initial, 'top-left', -30, -20, proportional)).toEqual({
      left: 70,
      top: 80,
      width: 390,
      height: 260,
    });
    const limited = resizeFrom(initial, 'right', 500, 0, { ...proportional, maxHeight: 260 });
    expect(limited.width).toBe(390);
    expect(cursorFor(limited, 'right', { ...proportional, maxHeight: 260 })).toBe('w-resize');
  });

  it('keeps the fixed edge or center when resizing proportionally', () => {
    const proportional = { ...constraints, aspectRatio: 4 / 3 };
    expect(resizeFrom(start, 'right', 40, 0, { ...proportional, alignment: 'top-center' })).toEqual(
      {
        ...start,
        left: 80,
        width: 360,
        height: 270,
      },
    );
    expect(resizeFrom(start, 'right', 40, 0, { ...proportional, fixedSide: 'bottom' })).toEqual({
      ...start,
      top: 70,
      width: 360,
      height: 270,
    });
    expect(
      resizeFrom(start, 'bottom-left', -40, 30, { ...proportional, alignment: 'center' }),
    ).toEqual({
      left: 80,
      top: 85,
      width: 360,
      height: 270,
    });
  });

  it('changes both dimensions at the bottom right corner', () => {
    expect(resizeFrom(start, 'bottom-right', 50, 30, constraints)).toEqual({
      ...start,
      width: 370,
      height: 270,
    });
  });

  it('keeps the right and bottom edges fixed when resizing from the top left', () => {
    expect(resizeFrom(start, 'top-left', -40, 35, constraints)).toEqual({
      left: 60,
      top: 135,
      width: 360,
      height: 205,
    });
  });

  it('resizes around the horizontal center and the top edge when aligned at the top', () => {
    const aligned = { ...constraints, alignment: 'top-center' as const };
    expect(resizeFrom(start, 'bottom-left', -41, 32, aligned, 8)).toEqual({
      left: 80,
      top: 100,
      width: 360,
      height: 272,
    });
    expect(resizeFrom(start, 'bottom-right', 500, 500, aligned)).toEqual({
      left: 12,
      top: 100,
      width: 496,
      height: 488,
    });
  });

  it('retains the center on both axes with centered alignment', () => {
    expect(
      resizeFrom(start, 'top-right', 80, -40, { ...constraints, alignment: 'center' }),
    ).toEqual({
      left: 60,
      top: 80,
      width: 400,
      height: 280,
    });
  });

  it('keeps a moved aligned window accessible when the viewport gets smaller', () => {
    const narrow = { ...constraints, bounds: { left: 12, top: 12, width: 300, height: 280 } };
    expect(
      fitAlignedResize({ ...start, left: 250, top: 200 }, { ...narrow, alignment: 'top-center' }),
    ).toEqual({ left: 88, top: 132, width: 224, height: 160 });
  });

  it('rounds fractional drag sizes without moving the fixed edges', () => {
    const fractionalPosition = { ...start, left: 100.25, top: 100.75 };
    expect(resizeFrom(fractionalPosition, 'top-left', -40.4, 35.6, constraints)).toEqual({
      left: 60.25,
      top: 136.75,
      width: 360,
      height: 204,
    });
  });

  it('fits a fractional viewport limit to the last whole pixel', () => {
    const bounds = { ...constraints.bounds, width: 776.9 };
    const limit = { ...constraints, bounds };
    expect(resizeFrom(start, 'right', 500, 0, limit).width).toBe(688);
    expect(resizeFrom(start, 'right', 500, 0, limit, 8).width).toBe(688);
  });

  it('ignores deltas on disabled axes', () => {
    expect(resizeFrom(start, 'bottom-right', 40, 30, { ...constraints, axes: 'width' })).toEqual({
      ...start,
      width: 360,
    });
    expect(resizeFrom(start, 'left', -35, 40, constraints)).toEqual({
      ...start,
      left: 65,
      width: 355,
    });
    expect(resizeFrom(start, 'bottom', 10, 30, constraints)).toEqual({ ...start, height: 270 });
  });

  it('clamps both dimensions at the minimum and at the viewport margin', () => {
    expect(resizeFrom(start, 'bottom-right', -500, -500, constraints)).toEqual({
      ...start,
      width: 224,
      height: 160,
    });
    expect(resizeFrom(start, 'bottom-right', 500, 500, constraints)).toEqual({
      ...start,
      width: 688,
      height: 488,
    });
  });

  it('uses the available space when smaller than the configured minimum', () => {
    const narrow = { ...constraints, bounds: { left: 100, top: 12, width: 180, height: 576 } };
    expect(resizeFrom({ ...start, width: 150 }, 'right', 50, 0, narrow).width).toBe(180);
  });

  it('keeps the initial rectangle on pickup after scrolling', () => {
    const partiallyVisible = { left: 10, top: -50, width: 210, height: 160 };
    expect(resizeFrom(partiallyVisible, 'top', 0, -50, constraints)).toEqual(partiallyVisible);
    expect(resizeFrom(partiallyVisible, 'left', 0, 0, constraints)).toEqual(partiallyVisible);
  });

  it('lets a previously constrained window grow from its actual size without shrinking further', () => {
    const small = { ...start, width: 180, height: 100 };
    expect(resizeFrom(small, 'bottom', 0, -1, constraints)).toEqual(small);
    expect(resizeFrom(small, 'bottom', 0, 1, constraints)).toEqual({ ...small, height: 101 });
    expect(resizeFrom(small, 'left', -1, 0, constraints)).toEqual({
      ...small,
      left: 99,
      width: 181,
    });
    expect(resizeFrom(small, 'left', 1, 0, constraints)).toEqual(small);
  });

  it('snaps only changed dimensions and keeps the opposite edge fixed', () => {
    const offGrid = { ...start, height: 237 };
    expect(resizeFrom(offGrid, 'bottom-left', -33, 0, constraints, 8)).toEqual({
      ...offGrid,
      left: 68,
      width: 352,
    });
    expect(resizeFrom(start, 'right', 36, 0, constraints, 8).width).toBe(360);
    expect(resizeFrom(start, 'right', 35.9, 0, constraints, 8).width).toBe(352);
    expect(resizeFrom(start, 'right', 90, 0, { ...constraints, maxWidth: 365 }, 8).width).toBe(365);
  });

  it('resizes both dimensions in grid steps while dragging a corner', () => {
    const initial = { ...start, width: 360, height: 216 };
    const points = { widths: [380], heights: [230], sizes: [] };
    const sizes = [4, 11, 12, 20, 35, 36, 20].map((delta) => {
      const { width, height } = resizeFrom(
        initial,
        'bottom-right',
        delta,
        delta,
        constraints,
        24,
        points,
      );
      return [width, height];
    });
    expect(sizes).toEqual([
      [360, 216],
      [360, 216],
      [384, 240],
      [384, 240],
      [384, 240],
      [408, 264],
      [384, 240],
    ]);
  });

  it('attracts only the dimension being dragged and skips points outside the limits', () => {
    const points = { widths: [355], heights: [275], sizes: [] };
    expect(resizeFrom(start, 'left', -32, 0, constraints, 0, points)).toEqual({
      ...start,
      left: 65,
      width: 355,
    });
    expect(
      resizeFrom(start, 'right', 32, 0, { ...constraints, maxWidth: 354 }, 0, points).width,
    ).toBe(352);
  });

  it('catches the nearest width, holds it past the entry threshold and releases it', () => {
    const points = { widths: [380, 360], heights: [], sizes: [], radius: 16 };
    const drag = (dx: number, previous?: ResizeResult) =>
      resolveResize(start, 'bottom-left', -dx, 20, constraints, 0, points, previous);
    expect(drag(23).snapped).toBeNull();
    const caught = drag(24);
    expect(caught).toEqual({
      rect: { ...start, left: 60, width: 360, height: 260 },
      snapped: 'width',
    });
    expect(drag(16, caught)).toEqual(caught);
    expect(drag(15, caught).snapped).toBeNull();
    expect(drag(48).rect.width).toBe(360);
  });

  it('keeps only the snapped axis when the pointer returns to the pickup point', () => {
    const initial = { ...start, width: 380 };
    const points = { widths: [400], heights: [240], sizes: [], radius: 16 };
    const caught = resolveResize(initial, 'bottom-right', 4, 0, constraints, 0, points);
    expect(caught).toEqual({ rect: { ...initial, width: 400 }, snapped: 'width' });
    expect(resolveResize(initial, 'bottom-right', 0, 0, constraints, 0, points, caught)).toEqual(
      caught,
    );
    expect(
      resolveResize(initial, 'bottom-right', -5, 0, constraints, 0, points, caught).snapped,
    ).toBeNull();
  });

  it('keeps a size preset at zero delta but releases it at the resize limit', () => {
    const points = { widths: [], heights: [], sizes: [{ width: 330, height: 250 }] };
    const limits = { ...constraints, maxWidth: 331 };
    const caught = resolveResize(start, 'bottom-right', 5, 5, limits, 0, points);
    expect(caught.snapped).toBe('both');
    expect(resolveResize(start, 'bottom-right', 0, 0, limits, 0, points, caught)).toEqual(caught);
    expect(resolveResize(start, 'bottom-right', 11, 5, limits, 0, points, caught)).toEqual({
      rect: { ...start, width: 331, height: 245 },
      snapped: null,
    });
  });

  it('reaches either limit even with a nearby active snap point', () => {
    const points = { widths: [400], heights: [164], sizes: [] };
    const limits = { ...constraints, maxWidth: 401 };
    const caught = resolveResize(start, 'bottom-right', 80, -76, limits, 0, points);
    expect(caught.snapped).toBe('both');
    expect(resolveResize(start, 'bottom-right', 81, -80, limits, 0, points, caught)).toEqual({
      rect: { ...start, width: 401, height: 160 },
      snapped: null,
    });
  });

  it('attracts to a preset when both dimensions are close', () => {
    const points = { widths: [], heights: [], sizes: [{ width: 400, height: 300 }] };
    expect(resizeFrom(start, 'bottom-right', 77, 58, constraints, 0, points)).toEqual({
      ...start,
      width: 400,
      height: 300,
    });
    expect(resizeFrom(start, 'bottom-right', 77, 20, constraints, 0, points)).toEqual({
      ...start,
      width: 397,
      height: 260,
    });
  });

  it('uses the unchanged axis to match a preset when dragging a corner', () => {
    const points = { widths: [], heights: [], sizes: [{ width: 360, height: 240 }] };
    expect(resolveResize(start, 'bottom-right', 38, 0, constraints, 0, points)).toEqual({
      rect: { ...start, width: 360 },
      snapped: 'both',
    });
    expect(resolveResize(start, 'right', 38, 0, constraints, 0, points)).toEqual({
      rect: { ...start, width: 358 },
      snapped: null,
    });
  });

  it('reports an axis snap only when the gesture changes that axis', () => {
    const points = { widths: [], heights: [240, 280], sizes: [] };
    expect(resolveResize(start, 'right', 30, 0, constraints, 0, points).snapped).toBeNull();
    expect(resolveResize(start, 'bottom', 0, 38, constraints, 0, points).snapped).toBe('height');
    expect(
      resolveResize(start, 'bottom', 0, 100, { ...constraints, maxHeight: 280 }, 0, points).snapped,
    ).toBeNull();
  });

  it('points inward at the maximum size and restores both directions away from limits', () => {
    const limits = { ...constraints, maxWidth: 320, maxHeight: 240 };
    expect(cursorFor(start, 'right', limits)).toBe('w-resize');
    expect(cursorFor(start, 'left', limits)).toBe('e-resize');
    expect(cursorFor(start, 'bottom', limits)).toBe('n-resize');
    expect(cursorFor(start, 'top', limits)).toBe('s-resize');
    expect(cursorFor(start, 'bottom-right', limits)).toBe('nw-resize');
    expect(cursorFor(start, 'bottom-left', limits)).toBe('ne-resize');
    expect(cursorFor({ ...start, width: 300 }, 'bottom-right', limits)).toBe('ew-resize');
    expect(cursorFor({ ...start, width: 300, height: 220 }, 'bottom-right', limits)).toBe(
      'nwse-resize',
    );
    expect(cursorFor({ ...start, width: 224 }, 'right', limits)).toBe('e-resize');
    expect(cursorFor(start, 'right', { ...limits, minWidth: 320 })).toBe('not-allowed');
  });
});

describe('resize shortcuts', () => {
  it('moves edges in physical directions and keeps the opposite edge fixed', () => {
    const delta = keyDelta('ArrowLeft', false, start, 'left', constraints)!;
    expect(resizeFrom(start, 'left', ...delta, constraints)).toEqual({
      ...start,
      left: 92,
      width: 328,
    });
    expect(keyDelta('ArrowRight', true, start, 'left', constraints)).toEqual([32, 0]);
    expect(keyDelta('ArrowRight', false, start, 'left', constraints, 24)).toEqual([24, 0]);
    expect(keyDelta('ArrowRight', true, start, 'left', constraints, 24)).toEqual([72, 0]);
    expect(keyDelta('PageUp', false, start, 'left', constraints)).toEqual([-32, 0]);
    expect(keyDelta('PageUp', false, start, 'bottom', constraints)).toEqual([0, -32]);
  });

  it('reaches exact configured limits and leaves other keys to their normal handlers', () => {
    const limits = { ...constraints, minWidth: 225, maxWidth: 365 };
    const home = keyDelta('Home', false, start, 'right', limits)!;
    const end = keyDelta('End', false, start, 'right', limits)!;
    expect(resizeFrom(start, 'right', ...home, limits).width).toBe(225);
    expect(resizeFrom(start, 'right', ...end, limits).width).toBe(365);
    expect(keyDelta('Home', false, start, 'bottom-right', limits)).toBeUndefined();
    expect(keyDelta('ArrowUp', false, start, 'right', limits)).toBeUndefined();
  });
});
