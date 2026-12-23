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
export type ResizeAlignment = 'top-center' | 'center';
export type ResizeConstraints = ResizeLimits & {
  axes: ResizeAxes;
  bounds: ResizeRect;
  alignment?: ResizeAlignment;
};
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
  const center = startEdge + size / 2;
  const centered = constraints.alignment && (horizontal || constraints.alignment === 'center');
  const available = centered
    ? 2 * Math.min(center - near, far - center)
    : direction < 0 && !constraints.alignment
      ? endEdge - near
      : far - startEdge;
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
    left: start.left + (start.width - width) * (constraints.alignment ? 0.5 : Number(x < 0)),
    top:
      start.top +
      (start.height - height) *
        (constraints.alignment === 'center' ? 0.5 : Number(y < 0 && !constraints.alignment)),
    width,
    height,
  };
}

export function fitAlignedResize(
  rect: ResizeRect,
  constraints: ResizeConstraints & { alignment: ResizeAlignment },
): ResizeRect {
  const { bounds, alignment } = constraints;
  const minWidth = Math.min(constraints.minWidth, bounds.width);
  const minHeight = Math.min(constraints.minHeight, bounds.height);
  const centerY = alignment === 'center';
  const originX = clamp(
    rect.left + rect.width / 2,
    bounds.left + minWidth / 2,
    bounds.left + bounds.width - minWidth / 2,
  );
  const originY = clamp(
    rect.top + (centerY ? rect.height / 2 : 0),
    bounds.top + (centerY ? minHeight / 2 : 0),
    bounds.top + bounds.height - (centerY ? minHeight / 2 : minHeight),
  );
  const start = {
    ...rect,
    left: originX - rect.width / 2,
    top: originY - (centerY ? rect.height / 2 : 0),
  };
  const width = boundedSize(start.width, resizeRange(start, 'width', 1, constraints, false));
  const height = boundedSize(start.height, resizeRange(start, 'height', 1, constraints, false));
  return resizeFrom(start, 'bottom-right', width - start.width, height - start.height, {
    ...constraints,
    axes: 'both',
  });
}

export function boundedSize(
  value: number,
  range: { min: number; max: number },
  gridStep = 0,
): number {
  const { min, max } = wholePixelRange(range.min, range.max);
  const size = clamp(value, min, max);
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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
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
