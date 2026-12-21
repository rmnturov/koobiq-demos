import type { Point } from '@angular/cdk/drag-drop';

export function readPosition(key: string): Point | undefined {
  try {
    const value = localStorage.getItem(key);
    if (!value) return;
    const point = JSON.parse(value);
    if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) {
      return { x: point.x, y: point.y };
    }
  } catch {
    // Storage can be blocked or contain data from an older version.
  }
  return undefined;
}

export function savePosition(key: string, point: Point): void {
  try {
    localStorage.setItem(key, JSON.stringify(point));
  } catch {
    // Dragging still works when storage is disabled or full.
  }
}

// Store the top-left corner relative to the available area. The CDK needs
// a translation relative to the layout position at the current screen size.
export function dragOffset(point: Point, bounds: DOMRect, rect: DOMRect): Point {
  const x = Math.max(0, Math.min(point.x, bounds.width - rect.width));
  const y = Math.max(0, Math.min(point.y, bounds.height - rect.height));
  return { x: bounds.left + x - rect.left, y: bounds.top + y - rect.top };
}
