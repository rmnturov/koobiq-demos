export type ResizeSide = 'top' | 'right' | 'bottom' | 'left';
export type ResizeCorner = `${'top' | 'bottom'}-${'left' | 'right'}`;
export type ResizeHandle = ResizeSide | ResizeCorner;
export type ResizeAxes = 'width' | 'height' | 'both';
export type ResizeZones = 'off' | 'corner' | 'sides' | 'both';
export type ResizeRect = { left: number; top: number; width: number; height: number };
export type ResizeSnapPoints = {
  widths: readonly number[];
  heights: readonly number[];
  sizes: readonly Pick<ResizeRect, 'width' | 'height'>[];
  radius?: number;
};
export type ResizeResult = { rect: ResizeRect; snapped: ResizeAxes | null };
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
  fixedSide?: ResizeSide;
  aspectRatio?: number;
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

export function expandToBounds(
  rect: ResizeRect,
  target: ResizeHandle | ResizeAxes,
  bounds: ResizeRect,
): ResizeRect {
  if (target === 'both') return bounds;
  if (target === 'width') return { ...rect, left: bounds.left, width: bounds.width };
  if (target === 'height') return { ...rect, top: bounds.top, height: bounds.height };

  const [x, y] = directionFor(target, 'both');
  const left = x < 0 ? bounds.left : rect.left;
  const right = x > 0 ? bounds.left + bounds.width : rect.left + rect.width;
  const top = y < 0 ? bounds.top : rect.top;
  const bottom = y > 0 ? bounds.top + bounds.height : rect.top + rect.height;
  return { left, top, width: right - left, height: bottom - top };
}

export function fitToBounds(rect: ResizeRect, bounds: ResizeRect): ResizeRect {
  const width = Math.min(rect.width, bounds.width);
  const height = Math.min(rect.height, bounds.height);
  return {
    left: clamp(rect.left, bounds.left, bounds.left + bounds.width - width),
    top: clamp(rect.top, bounds.top, bounds.top + bounds.height - height),
    width,
    height,
  };
}

export function resizeRange(
  start: ResizeRect,
  axis: 'width' | 'height',
  direction: Direction,
  constraints: ResizeConstraints,
  preserveStart = true,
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
  // After scrolling, a popup can extend past the viewport or still be smaller than its minimum.
  // Allow it to grow from the displayed size without letting it shrink further.
  const min = preserveStart ? Math.min(size, minSize) : minSize;
  const space = preserveStart ? Math.max(size, available) : available;
  return wholePixelRange(min, Math.min(space, maxSize ?? Infinity));
}

export function resizeFrom(
  start: ResizeRect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  constraints: ResizeConstraints,
  gridStep = 0,
  points?: ResizeSnapPoints,
): ResizeRect {
  return resolveResize(start, handle, dx, dy, constraints, gridStep, points).rect;
}

export function resolveResize(
  start: ResizeRect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  constraints: ResizeConstraints,
  gridStep = 0,
  points?: ResizeSnapPoints,
  previous?: ResizeResult,
): ResizeResult {
  const [x, y] = directionFor(handle, constraints.axes);
  const ratio = constraints.aspectRatio;
  if (ratio) {
    if (!(x * dx || y * dy)) return { rect: start, snapped: null };
    // Project the pointer movement onto the handle's proportional resize direction.
    const horizontal = x;
    const vertical = y / ratio;
    const widthDelta = (dx * horizontal + dy * vertical) / (horizontal ** 2 + vertical ** 2);
    const [anchorX, anchorY] = proportionalDirection(x, y, constraints);
    const width = boundedSize(
      start.width + widthDelta,
      proportionalWidthRange(start, anchorX, anchorY, constraints, ratio),
    );
    const height = width / ratio;
    return {
      rect: {
        left: start.left + ((start.width - width) * (1 - anchorX)) / 2,
        top: start.top + ((start.height - height) * (1 - anchorY)) / 2,
        width,
        height,
      },
      snapped: null,
    };
  }
  // Returning to the pickup point must not release an axis that's still in range.
  const heldWidth =
    previous?.snapped === 'width' || previous?.snapped === 'both' ? previous.rect.width : undefined;
  const heldHeight =
    previous?.snapped === 'height' || previous?.snapped === 'both'
      ? previous.rect.height
      : undefined;
  const widthRange =
    x && (dx || heldWidth !== undefined) ? resizeRange(start, 'width', x, constraints) : undefined;
  const heightRange =
    y && (dy || heldHeight !== undefined)
      ? resizeRange(start, 'height', y, constraints)
      : undefined;
  const rawWidth = start.width + x * dx;
  const rawHeight = start.height + y * dy;
  let width = widthRange ? boundedSize(rawWidth, widthRange, gridStep) : start.width;
  let height = heightRange ? boundedSize(rawHeight, heightRange, gridStep) : start.height;
  let snapped: ResizeAxes | null = null;

  if (points && !gridStep) {
    const radius = points.radius ?? 12;
    const snapWidth =
      widthRange && nearestPoint(rawWidth, widthRange, points.widths, radius, heldWidth);
    const snapHeight =
      heightRange && nearestPoint(rawHeight, heightRange, points.heights, radius, heldHeight);
    if (snapWidth !== undefined) {
      width = snapWidth;
      snapped = 'width';
    }
    if (snapHeight !== undefined) {
      height = snapHeight;
      snapped = snapped ? 'both' : 'height';
    }
    if (x && y && (dx || dy || previous?.snapped === 'both') && points.sizes.length) {
      const w = widthRange ?? resizeRange(start, 'width', x, constraints);
      const h = heightRange ?? resizeRange(start, 'height', y, constraints);
      let nearest = Infinity;
      for (const size of points.sizes) {
        const distance = Math.max(
          snapDistance(rawWidth, size.width, w),
          snapDistance(rawHeight, size.height, h),
        );
        const held = heldWidth === size.width && heldHeight === size.height;
        if (distance <= snapRadius(radius, held) && distance < nearest) {
          nearest = distance;
          width = size.width;
          height = size.height;
          snapped = 'both';
        }
      }
    }
  }
  return {
    rect: {
      left: start.left + (start.width - width) * (constraints.alignment ? 0.5 : Number(x < 0)),
      top:
        start.top +
        (start.height - height) *
          (constraints.alignment === 'center' ? 0.5 : Number(y < 0 && !constraints.alignment)),
      width,
      height,
    },
    snapped,
  };
}

// A side drag normally grows the other axis around its center. Respect fixed popup
// edges and the modal's alignment even when Shift temporarily locks the ratio.
function proportionalDirection(
  x: Direction,
  y: Direction,
  { alignment, fixedSide }: ResizeConstraints,
): [Direction, Direction] {
  return [
    alignment ? 0 : fixedSide === 'left' ? 1 : fixedSide === 'right' ? -1 : x,
    alignment === 'center'
      ? 0
      : alignment === 'top-center' || fixedSide === 'top'
        ? 1
        : fixedSide === 'bottom'
          ? -1
          : y,
  ];
}

function proportionalWidthRange(
  rect: ResizeRect,
  x: Direction,
  y: Direction,
  constraints: ResizeConstraints,
  ratio: number,
): { min: number; max: number } {
  const centered = { ...constraints, alignment: 'center' } as const;
  const width = resizeRange(rect, 'width', x || 1, x ? constraints : centered);
  const height = resizeRange(rect, 'height', y || 1, y ? constraints : centered);
  return wholePixelRange(
    Math.max(width.min, height.min * ratio),
    Math.min(width.max, height.max * ratio),
  );
}

// A nearby snap point must never prevent reaching a size limit.
function snapDistance(
  raw: number,
  point: number,
  { min, max }: { min: number; max: number },
): number {
  if (point < min || point > max) return Infinity;
  if ((raw <= min && point !== min) || (raw >= max && point !== max)) return Infinity;
  return Math.abs(raw - point);
}

// Release farther from the target so small pointer movements don't toggle the snap.
function snapRadius(radius: number, held: boolean): number {
  return held ? radius * 1.5 : radius;
}

function nearestPoint(
  raw: number,
  range: { min: number; max: number },
  points: readonly number[],
  radius: number,
  held?: number,
): number | undefined {
  let nearest: number | undefined;
  for (const point of points) {
    const distance = snapDistance(raw, point, range);
    if (
      distance <= snapRadius(radius, point === held) &&
      (nearest === undefined || distance < Math.abs(raw - nearest))
    )
      nearest = point;
  }
  return nearest;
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

  const lower = Math.max(min, Math.floor(size / gridStep) * gridStep);
  const upper = Math.min(max, Math.ceil(size / gridStep) * gridStep);
  return size - lower < upper - size ? lower : upper;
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
): string {
  const [x, y] = directionFor(handle, constraints.axes);
  const ratio = constraints.aspectRatio;
  const width = ratio
    ? proportionalWidthRange(rect, ...proportionalDirection(x, y, constraints), constraints, ratio)
    : resizeRange(rect, 'width', x, constraints);
  const height = ratio
    ? { min: width.min / ratio, max: width.max / ratio }
    : resizeRange(rect, 'height', y, constraints);
  const horizontal = x ? cursorAxis(rect.width, width, x, 'w', 'e', 'ew') : '';
  const vertical = y ? cursorAxis(rect.height, height, y, 'n', 's', 'ns') : '';

  if (horizontal === 'ew' && vertical === 'ns') return x === y ? 'nwse-resize' : 'nesw-resize';
  if (horizontal === 'ew' || vertical === 'ns')
    return horizontal === 'ew' ? 'ew-resize' : 'ns-resize';
  const direction = vertical + horizontal;
  return direction ? `${direction}-resize` : 'not-allowed';
}

function cursorAxis(
  size: number,
  { min, max }: { min: number; max: number },
  direction: Direction,
  negative: string,
  positive: string,
  both: string,
): string {
  const canGrow = size < max - 0.01;
  const canShrink = size > min + 0.01;
  if (canGrow && canShrink) return both;
  if (canGrow) return direction < 0 ? negative : positive;
  if (canShrink) return direction < 0 ? positive : negative;
  return '';
}

export function keyDelta(
  key: string,
  shift: boolean,
  start: ResizeRect,
  handle: ResizeHandle,
  constraints: ResizeConstraints,
  gridStep = 0,
): [number, number] | undefined {
  const [x, y] = directionFor(handle, constraints.axes);
  const step = gridStep ? gridStep * (shift ? 3 : 1) : shift ? resizeLargeStep : resizeStep;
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
