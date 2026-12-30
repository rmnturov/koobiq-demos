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
  handle: ResizeHandle,
  bounds: ResizeRect,
  bothSides: boolean,
): ResizeRect {
  const [x, y] = directionFor(handle, 'both');
  const left = x < 0 || (bothSides && x !== 0) ? bounds.left : rect.left;
  const right =
    x > 0 || (bothSides && x !== 0) ? bounds.left + bounds.width : rect.left + rect.width;
  const top = y < 0 || (bothSides && y !== 0) ? bounds.top : rect.top;
  const bottom =
    y > 0 || (bothSides && y !== 0) ? bounds.top + bounds.height : rect.top + rect.height;
  return { left, top, width: right - left, height: bottom - top };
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
): { rect: ResizeRect; snapped: boolean } {
  const [x, y] = directionFor(handle, constraints.axes);
  const ratio = constraints.aspectRatio;
  if (ratio) {
    if (!(x * dx || y * dy)) return { rect: start, snapped: false };
    // Project the pointer movement onto the handle's proportional resize direction.
    const horizontal = x;
    const vertical = y / ratio;
    const widthDelta = (dx * horizontal + dy * vertical) / (horizontal ** 2 + vertical ** 2);
    const width = boundedSize(
      start.width + widthDelta,
      proportionalWidthRange(start, x, y, constraints, ratio),
    );
    const height = width / ratio;
    return {
      rect: {
        left: start.left + ((start.width - width) * (1 - x)) / 2,
        top: start.top + ((start.height - height) * (1 - y)) / 2,
        width,
        height,
      },
      snapped: false,
    };
  }
  const widthRange = dx && x ? resizeRange(start, 'width', x, constraints) : undefined;
  const heightRange = dy && y ? resizeRange(start, 'height', y, constraints) : undefined;
  const rawWidth = start.width + x * dx;
  const rawHeight = start.height + y * dy;
  let width = widthRange ? boundedSize(rawWidth, widthRange, gridStep) : start.width;
  let height = heightRange ? boundedSize(rawHeight, heightRange, gridStep) : start.height;
  let snapped = false;

  if (points && !gridStep) {
    const radius = points.radius ?? 12;
    if (widthRange) width = snapToAxis(rawWidth, width, widthRange, points.widths, radius);
    if (heightRange) height = snapToAxis(rawHeight, height, heightRange, points.heights, radius);
    let preset;
    let strength = 0;
    if (x && y && (dx || dy) && points.sizes.length) {
      const presetWidthRange = widthRange ?? resizeRange(start, 'width', x, constraints);
      const presetHeightRange = heightRange ?? resizeRange(start, 'height', y, constraints);
      for (const size of points.sizes) {
        const attraction = Math.min(
          snapAttraction(rawWidth, size.width, presetWidthRange, radius),
          snapAttraction(rawHeight, size.height, presetHeightRange, radius),
        );
        if (attraction > strength) {
          preset = size;
          strength = attraction;
        }
      }
    }
    if (preset) {
      width = blendSize(width, preset.width, strength);
      height = blendSize(height, preset.height, strength);
    }
    snapped =
      (!!widthRange &&
        points.widths.includes(width) &&
        snapAttraction(rawWidth, width, widthRange, radius) > 0) ||
      (!!heightRange &&
        points.heights.includes(height) &&
        snapAttraction(rawHeight, height, heightRange, radius) > 0) ||
      (!!preset && width === preset.width && height === preset.height);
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

function snapAttraction(
  value: number,
  point: number,
  { min, max }: { min: number; max: number },
  maxRadius: number,
) {
  if (point < min || point > max) return 0;
  const radius = Math.min(maxRadius, point - min || maxRadius, max - point || maxRadius);
  return clamp((radius - Math.abs(value - point)) / (radius * (2 / 3)), 0, 1);
}

function blendSize(size: number, point: number, strength: number): number {
  return Math.round(size + (point - size) * strength);
}

function snapToAxis(
  raw: number,
  size: number,
  range: { min: number; max: number },
  points: readonly number[],
  radius: number,
): number {
  let target = size;
  let strength = 0;
  for (const point of points) {
    const attraction = snapAttraction(raw, point, range, radius);
    if (attraction > strength) {
      target = point;
      strength = attraction;
    }
  }
  return blendSize(size, target, strength);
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
    ? proportionalWidthRange(rect, x, y, constraints, ratio)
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
