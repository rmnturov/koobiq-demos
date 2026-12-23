import { describe, expect, it } from 'vitest';
import {
  cursorFor,
  fitAlignedResize,
  keyDelta,
  resizeFrom,
  type ResizeConstraints,
} from './resize-geometry';

const start = { left: 100, top: 100, width: 320, height: 240 };
const constraints: ResizeConstraints = {
  bounds: { left: 12, top: 12, width: 776, height: 576 },
  axes: 'both',
  minWidth: 224,
  minHeight: 160,
};

describe('resizeFrom', () => {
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

  it('recomputes the cursor when an axis is blocked or the pointer reverses', () => {
    const limits = { ...constraints, maxWidth: 320, maxHeight: 240 };
    expect(cursorFor(start, 'bottom-right', limits)).toBe('nwse-resize');
    expect(cursorFor(start, 'bottom-right', limits, 5, -5)).toBe('ns-resize');
    expect(cursorFor(start, 'bottom-right', limits, 5, 5)).toBe('not-allowed');
    expect(cursorFor(start, 'bottom-right', limits, -5, -5)).toBe('nwse-resize');
    expect(cursorFor(start, 'bottom-left', limits)).toBe('nesw-resize');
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
