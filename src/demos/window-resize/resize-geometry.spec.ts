import { describe, expect, it } from 'vitest';
import { resizeFrom } from './resize-geometry';

const start = { left: 100, top: 100, width: 320, height: 240 };
const viewport = { width: 800, height: 600 };

describe('resizeFrom', () => {
  it('changes both dimensions at the bottom right corner', () => {
    expect(resizeFrom(start, 'corner', 50, 30, viewport)).toEqual({
      ...start,
      width: 370,
      height: 270,
    });
  });

  it('keeps the right side fixed when the left side moves', () => {
    expect(resizeFrom(start, 'left', -35, 40, viewport)).toEqual({
      ...start,
      left: 65,
      width: 355,
    });
  });

  it('keeps the bottom side fixed when the top side moves', () => {
    expect(resizeFrom(start, 'top', 40, 35, viewport)).toEqual({
      ...start,
      top: 135,
      height: 205,
    });
  });

  it('changes only the dimension perpendicular to the selected side', () => {
    expect(resizeFrom(start, 'right', 10, 30, viewport)).toEqual({ ...start, width: 330 });
    expect(resizeFrom(start, 'bottom', 10, 30, viewport)).toEqual({ ...start, height: 270 });
  });

  it('clamps both dimensions at the minimum and at the viewport margin', () => {
    expect(resizeFrom(start, 'corner', -500, -500, viewport)).toEqual({
      ...start,
      width: 224,
      height: 160,
    });
    expect(resizeFrom(start, 'corner', 500, 500, viewport)).toEqual({
      ...start,
      width: 688,
      height: 488,
    });
  });

  it('keeps the initial rectangle on a narrow screen or after scrolling', () => {
    const partlyVisible = { left: 10, top: -50, width: 210, height: 160 };
    expect(resizeFrom(partlyVisible, 'left', 0, 0, { width: 232, height: 320 })).toEqual(
      partlyVisible,
    );
    expect(resizeFrom(partlyVisible, 'top', 0, -50, viewport)).toEqual(partlyVisible);
  });
});
