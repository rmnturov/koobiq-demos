export type ResizeSide = 'top' | 'right' | 'bottom' | 'left';
export type ResizeCorner = `${'top' | 'bottom'}-${'left' | 'right'}`;
export type ResizeHandle = ResizeSide | ResizeCorner;
export type ResizeAxes = 'width' | 'height' | 'both';
export type ResizeZones = 'off' | 'corner' | 'sides' | 'both';
export type ResizeRect = { left: number; top: number; width: number; height: number };
export type ResizeLimits = {
  minWidth: number;
  minHeight: number;
  maxWidth?: number;
  maxHeight?: number;
};
export type ResizeConstraints = ResizeLimits & { axes: ResizeAxes; bounds: ResizeRect };
export type Direction = -1 | 0 | 1;

export const resizeStep = 8;
export const resizeLargeStep = 32;

export function directionFor(handle: ResizeHandle, axes: ResizeAxes): [Direction, Direction] {
  return [
    axes === 'height' ? 0 : handle.endsWith('left') ? -1 : handle.endsWith('right') ? 1 : 0,
    axes === 'width' ? 0 : handle.startsWith('top') ? -1 : handle.startsWith('bottom') ? 1 : 0,
  ];
}

export function resizeRange(
  start: ResizeRect,
  axis: 'width' | 'height',
  direction: Direction,
  constraints: ResizeConstraints,
  preserveOutside = true,
): { min: number; max: number } {
  const horizontal = axis === 'width';
  const position = horizontal ? 'left' : 'top';
  const size = start[axis];
  if (!direction) return { min: size, max: size };

  const startEdge = start[position];
  const endEdge = startEdge + size;
  const near = constraints.bounds[position];
  const far = near + constraints.bounds[axis];
  const available = direction < 0 ? endEdge - near : far - startEdge;
  const maxSize = horizontal ? constraints.maxWidth : constraints.maxHeight;
  const minSize = horizontal ? constraints.minWidth : constraints.minHeight;
  // A scrolling anchor may already be partly outside. Preserve its current size on pickup.
  const space = preserveOutside ? Math.max(size, available) : available;
  return wholePixelRange(minSize, Math.min(space, maxSize ?? Infinity));
}

export function resizeFrom(
  start: ResizeRect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  constraints: ResizeConstraints,
  gridStep = 0,
): ResizeRect {
  const [x, y] = directionFor(handle, constraints.axes);
  const width =
    dx && x
      ? boundedSize(start.width + x * dx, resizeRange(start, 'width', x, constraints), gridStep)
      : start.width;
  const height =
    dy && y
      ? boundedSize(start.height + y * dy, resizeRange(start, 'height', y, constraints), gridStep)
      : start.height;
  return {
    left: x < 0 ? start.left + start.width - width : start.left,
    top: y < 0 ? start.top + start.height - height : start.top,
    width,
    height,
  };
}

export function boundedSize(
  value: number,
  range: { min: number; max: number },
  gridStep = 0,
): number {
  const { min, max } = wholePixelRange(range.min, range.max);
  const size = Math.max(min, Math.min(max, value));
  if (!gridStep) return Math.round(size);
  if (size === min || size === max) return size;

  const candidates = [
    min,
    max,
    Math.floor(size / gridStep) * gridStep,
    Math.ceil(size / gridStep) * gridStep,
  ];
  return candidates.reduce((nearest, candidate) => {
    if (candidate < min || candidate > max) return nearest;
    const distance = Math.abs(candidate - size);
    const nearestDistance = Math.abs(nearest - size);
    return distance < nearestDistance || (distance === nearestDistance && candidate > nearest)
      ? candidate
      : nearest;
  }, min);
}

function wholePixelRange(minimum: number, maximum: number): { min: number; max: number } {
  const max = Math.max(1, Math.floor(maximum));
  return { min: Math.min(Math.ceil(minimum), max), max };
}

export function cursorFor(
  rect: ResizeRect,
  handle: ResizeHandle,
  constraints: ResizeConstraints,
  dx = 0,
  dy = 0,
): string {
  const [x, y] = directionFor(handle, constraints.axes);
  const canMove = (size: number, { min, max }: { min: number; max: number }, delta: number) =>
    (delta >= 0 && size < max - 0.01) || (delta <= 0 && size > min + 0.01);
  const horizontal = canMove(rect.width, resizeRange(rect, 'width', x, constraints), x * dx);
  const vertical = canMove(rect.height, resizeRange(rect, 'height', y, constraints), y * dy);
  if (horizontal && vertical) return x === y ? 'nwse-resize' : 'nesw-resize';
  if (horizontal) return 'ew-resize';
  if (vertical) return 'ns-resize';
  return 'not-allowed';
}

export function keyDelta(
  key: string,
  shift: boolean,
  start: ResizeRect,
  handle: ResizeHandle,
  constraints: ResizeConstraints,
): [number, number] | undefined {
  const [x, y] = directionFor(handle, constraints.axes);
  const step = shift ? resizeLargeStep : resizeStep;
  if (key === 'ArrowLeft' && x) return [-step, 0];
  if (key === 'ArrowRight' && x) return [step, 0];
  if (key === 'ArrowUp' && y) return [0, -step];
  if (key === 'ArrowDown' && y) return [0, step];
  if (handle.includes('-')) return undefined;
  if (key === 'PageUp') return x ? [x * resizeLargeStep, 0] : [0, -resizeLargeStep];
  if (key === 'PageDown') return x ? [-x * resizeLargeStep, 0] : [0, resizeLargeStep];
  if (key !== 'Home' && key !== 'End') return undefined;

  const limit = key === 'Home' ? 'min' : 'max';
  return x
    ? [x * (resizeRange(start, 'width', x, constraints)[limit] - start.width), 0]
    : [0, y * (resizeRange(start, 'height', y, constraints)[limit] - start.height)];
}
