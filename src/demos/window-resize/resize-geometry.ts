export type ResizeMode = 'corner' | 'sides';
export type ResizeEdge = 'corner' | 'top' | 'right' | 'bottom' | 'left';
export type ResizeRect = { left: number; top: number; width: number; height: number };

const margin = 12;

export function resizeFrom(
  start: ResizeRect,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  viewport: Pick<ResizeRect, 'width' | 'height'>,
): ResizeRect {
  let { left, top } = start;
  let right = left + start.width;
  let bottom = top + start.height;
  const minWidth = Math.min(224, start.width);
  const minHeight = Math.min(160, start.height);

  // Keep an edge that already lies outside the viewport from jumping on pickup.
  if (edge === 'left') {
    left = clamp(left + dx, Math.min(margin, left), right - minWidth);
  }
  if (edge === 'right' || edge === 'corner') {
    right = clamp(right + dx, left + minWidth, Math.max(right, viewport.width - margin));
  }
  if (edge === 'top') {
    top = clamp(top + dy, Math.min(margin, top), bottom - minHeight);
  }
  if (edge === 'bottom' || edge === 'corner') {
    bottom = clamp(bottom + dy, top + minHeight, Math.max(bottom, viewport.height - margin));
  }

  return { left, top, width: right - left, height: bottom - top };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
