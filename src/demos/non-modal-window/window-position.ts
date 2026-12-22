import type { Point } from '@angular/cdk/drag-drop';

function fraction(offset: number, travel: number, previous = 0.5): number {
  // A full-width window can still move vertically. Keep its horizontal preference.
  if (travel <= 0) return previous;
  return Math.max(0, Math.min(1, offset / travel));
}

export function relativePosition(bounds: DOMRect, rect: DOMRect, previous?: Point): Point {
  return {
    x: fraction(rect.left - bounds.left, bounds.width - rect.width, previous?.x),
    y: fraction(rect.top - bounds.top, bounds.height - rect.height, previous?.y),
  };
}

export function readPosition(key: string, bounds: DOMRect, rect: DOMRect): Point | undefined {
  try {
    const value = localStorage.getItem(key);
    if (!value) return;
    const { x, y, unit } = JSON.parse(value);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (unit === 'relative' && x >= 0 && x <= 1 && y >= 0 && y <= 1) return { x, y };
    if (unit === undefined) {
      // Old records contain pixel offsets without the original viewport size.
      const point = {
        x: fraction(x, bounds.width - rect.width),
        y: fraction(y, bounds.height - rect.height),
      };
      if (bounds.width > rect.width && bounds.height > rect.height) savePosition(key, point);
      return point;
    }
  } catch {
    // Storage can be blocked or contain invalid data.
  }
  return undefined;
}

export function savePosition(key: string, { x, y }: Point): void {
  try {
    localStorage.setItem(key, JSON.stringify({ unit: 'relative', x, y }));
  } catch {
    // Dragging still works when storage is disabled or full.
  }
}

// Keep a usable part of the actual drag target inside the boundary, even for
// a narrow grip. Exclude the close button that overlaps a draggable header.
export function overflowLimits(rect: DOMRect, handle: DOMRect, close?: DOMRect) {
  const end = Math.min(handle.right, close?.left ?? handle.right);
  const width = Math.min(48, end - handle.left);
  const height = Math.min(24, handle.height);
  return {
    left: Math.max(0, end - rect.left - width),
    right: Math.max(0, rect.right - handle.left - width),
    top: Math.max(0, handle.bottom - rect.top - height),
    bottom: Math.max(0, rect.bottom - handle.top - height),
  };
}

export function overflowOffset(bounds: DOMRect, rect: DOMRect): Point {
  return {
    x: Math.min(0, rect.left - bounds.left) + Math.max(0, rect.right - bounds.right),
    y: Math.min(0, rect.top - bounds.top) + Math.max(0, rect.bottom - bounds.bottom),
  };
}
