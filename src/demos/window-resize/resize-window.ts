import { CdkDrag, CdkDragHandle, DragConstrainPosition } from '@angular/cdk/drag-drop';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqOverflowShadowContainer, KbqOverflowShadowTop } from '@koobiq/components/core';
import { KbqFormFieldModule } from '@koobiq/components/form-field';
import { KbqIconModule } from '@koobiq/components/icon';
import { KbqInputModule } from '@koobiq/components/input';
import { KbqScrollbar } from '@koobiq/components/scrollbar';
import { KbqSelectModule } from '@koobiq/components/select';
import {
  boundedSize,
  cursorFor,
  directionFor,
  expandToBounds,
  fitAlignedResize,
  fitToBounds,
  keyDelta,
  resizeFrom,
  resizeLargeStep,
  resizeRange,
  resizeStep,
  resolveResize,
  type Direction,
  type ResizeAlignment,
  type ResizeAxes,
  type ResizeConstraints,
  type ResizeCorner,
  type ResizeHandle,
  type ResizeLimits,
  type ResizeRect,
  type ResizeResult,
  type ResizeSide,
  type ResizeSnapPoints,
  type ResizeZones,
} from './resize-geometry';

export type ResizeOptions = {
  zones: ResizeZones;
  diagonalHandles?: boolean;
  axes: ResizeAxes;
  limits: ResizeLimits;
  gridStep: number;
  snapPoints: ResizeSnapPoints;
  cornerVisibility: 'always' | 'hover' | 'focus-within' | 'hover-or-focus';
};

export const defaultCornerVisibility = 'hover-or-focus';

type Expansion = { before: ResizeRect; targets: Set<ResizeHandle | ResizeAxes> };

type Gesture = {
  pointerId: number;
  target: HTMLElement;
  handle: ResizeHandle;
  start: ResizeRect;
  originX: number;
  originY: number;
  lastX: number;
  lastY: number;
  previous?: ResizeResult;
  constraints: ResizeConstraints;
  options: ResizeOptions;
  handles: ResizeHandle[];
  corner: ResizeCorner;
  cursor: string;
  layout: LayoutSnapshot;
};

type SizeEditor = {
  trigger: HTMLElement;
  x: Direction;
  y: Direction;
  width?: number | null;
  height?: number | null;
  layout: LayoutSnapshot;
};

type LayoutFit = { limits: ResizeLimits; viewport: number };

type LayoutSnapshot = {
  rect: ResizeRect | null;
  anchorWidth: number | null;
  anchorHeight: number | null;
  lastFit?: LayoutFit;
};

const labels: Record<ResizeHandle, string> = {
  left: 'Левая сторона',
  right: 'Правая сторона',
  top: 'Верхняя сторона',
  bottom: 'Нижняя сторона',
  'top-left': 'Верхний левый угол',
  'top-right': 'Верхний правый угол',
  'bottom-left': 'Нижний левый угол',
  'bottom-right': 'Нижний правый угол',
};

const sides: readonly ResizeSide[] = ['top', 'right', 'bottom', 'left'];
const corners: readonly ResizeCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const moveDirections: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const oppositeSide: Record<ResizeSide, ResizeSide> = {
  top: 'bottom',
  right: 'left',
  bottom: 'top',
  left: 'right',
};

@Component({
  selector: 'app-resize-window',
  imports: [
    CdkDrag,
    CdkDragHandle,
    FormsModule,
    KbqButtonModule,
    KbqFormFieldModule,
    KbqIconModule,
    KbqInputModule,
    KbqOverflowShadowContainer,
    KbqOverflowShadowTop,
    KbqScrollbar,
    KbqSelectModule,
    NgTemplateOutlet,
  ],
  templateUrl: './resize-window.html',
  styleUrl: './resize-window.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.dir]': "rtl() ? 'rtl' : 'ltr'",
    '[style.width.px]': 'anchorWidth()',
    '[style.height.px]': 'anchorHeight()',
    '[style.--modal-auto-height.px]': 'modalAutoHeight()',
    '[style.--configured-min-width.px]': 'options().limits.minWidth',
    '[style.--configured-max-width.px]': 'options().limits.maxWidth',
    '[style.--configured-min-height.px]': 'options().limits.minHeight',
    '[style.--configured-max-height.px]': 'options().limits.maxHeight',
    '(window:resize)': 'viewportChanged.update(value => value + 1)',
  },
})
export class ResizeWindow {
  readonly options = input.required<ResizeOptions>();
  readonly title = input.required<string>();
  readonly kind = input.required<'nonmodal' | 'modal' | 'popover'>();
  readonly rtl = input(false);
  readonly popoverSide = input<ResizeSide>('bottom');
  readonly keepAnchor = input(true);
  readonly modalDraggable = input(false);
  readonly nonmodalDraggable = input(true);
  readonly boundsElement = input<HTMLElement>();
  readonly edgePlacement = input<'outside' | 'centered'>('centered');
  readonly highlightScrollbars = input(false);
  readonly showSizeEditor = input(true);
  readonly showCloseButton = input(true);
  readonly frameless = input(false);
  readonly aspectRatio = input<number>();
  readonly expandOnDoubleClick = input(false);
  readonly maximizeOnDoubleClick = input(false);
  readonly boundsInset = input<number>();
  readonly showDimensions = input(true);
  readonly resizeAlignment = input<ResizeAlignment>();
  readonly cornerTemplate = input<TemplateRef<unknown>>();
  readonly editorSettings = input<TemplateRef<unknown>>();
  readonly editorSettingsActions = input<{
    limits: () => ResizeLimits | undefined;
    save: () => ResizeOptions | undefined;
    reset: () => void;
  }>();
  readonly closed = output<void>();
  readonly editorOpened = output<void>();
  readonly editorClosed = output<'cancel' | 'apply'>();

  protected readonly labels = labels;
  protected readonly fieldAxes = ['width', 'height'] as const;
  protected readonly step = resizeStep;
  protected readonly rect = signal<ResizeRect | null>(null);
  protected readonly anchorHeight = signal<number | null>(null);
  protected readonly anchorWidth = signal<number | null>(null);
  protected readonly modalAutoHeight = signal<number | null>(null);
  protected readonly viewportChanged = signal(0);
  protected readonly gesture = signal<Gesture | null>(null);
  private readonly snapActive = signal<ResizeAxes | null>(null);
  readonly snapped = this.snapActive.asReadonly();
  protected readonly effective = computed(() => this.gesture()?.options ?? this.options());
  protected readonly editor = signal<SizeEditor | null>(null);
  protected readonly announcement = signal('');
  protected readonly measured = signal<ResizeRect | null>(null);
  readonly dimensions = computed(() => this.rect() ?? this.measured());
  protected readonly headerHeight = signal(0);
  protected readonly compact = computed(
    () => (this.dimensions()?.height ?? 0) < this.headerHeight() + 32,
  );
  protected readonly bodyScrollable = signal(false);
  protected readonly titleClipped = signal(false);
  protected readonly overflowShadow = viewChild(KbqOverflowShadowContainer);
  protected readonly movable = computed(
    () =>
      (this.kind() === 'nonmodal' && this.nonmodalDraggable()) ||
      (this.kind() === 'modal' && this.modalDraggable()),
  );

  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly anchor = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly header = viewChild.required<ElementRef<HTMLElement>>('header');
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');
  private readonly scrollContent = viewChild<ElementRef<HTMLElement>>('scrollContent');
  private readonly bodyScrollbar = viewChild(KbqScrollbar);
  private readonly closeButton = viewChild('close', {
    read: ElementRef<HTMLButtonElement>,
  });
  private readonly sizeButton = viewChild('sizeButton', { read: ElementRef<HTMLButtonElement> });
  private readonly editorForm = viewChild<ElementRef<HTMLFormElement>>('editorForm');
  private suppressClick = false;
  private lastPointerTarget?: HTMLElement;
  private lastHandle?: ResizeHandle;
  private cursorCleanup?: () => void;
  private lastFit?: LayoutFit;
  private moveBounds?: ResizeRect;
  private expansion?: Animation;
  private expanded?: Expansion;
  private pickupX = 0;
  private moveSize?: ResizeRect;

  protected readonly corner = computed<ResizeCorner>(() => {
    const active = this.gesture()?.corner;
    if (active) return active;
    const side = this.kind() === 'popover' ? this.popoverSide() : 'bottom';
    const vertical = side === 'top' ? 'top' : 'bottom';
    const horizontal = side === 'left' || side === 'right' ? side : this.rtl() ? 'left' : 'right';
    return `${vertical}-${horizontal}`;
  });

  protected readonly handles = computed(() => {
    const active = this.gesture()?.handles;
    if (active) return active;
    const { zones, axes } = this.effective();
    if (zones === 'off') return [];
    const heldSide =
      this.kind() === 'popover' && this.keepAnchor() ? oppositeSide[this.popoverSide()] : '';
    const corner = this.corner();
    const available: readonly ResizeHandle[] =
      zones === 'corner'
        ? [corner]
        : zones === 'sides' && this.effective().diagonalHandles === false
          ? sides
          : [...sides, ...corners.filter((handle) => handle !== corner), corner];
    return available.filter(
      (handle) =>
        !handle.split('-').includes(heldSide) &&
        !(this.resizeAlignment() === 'top-center' && handle.startsWith('top')) &&
        directionFor(handle, axes).some(Boolean),
    );
  });

  protected readonly transformLabel = computed(() => {
    if (!this.handles().length) return 'Переместить окно';
    return this.movable() ? 'Переместить или изменить размер окна' : 'Изменить размер окна';
  });

  protected readonly editorDirections = computed(() => {
    const directions = this.handles().map((handle) => directionFor(handle, this.effective().axes));
    return {
      x: [...new Set(directions.map(([x]) => x).filter(Boolean))],
      y: [...new Set(directions.map(([, y]) => y).filter(Boolean))],
    };
  });

  protected readonly editorValues = computed(() => {
    const draft = this.editor();
    if (!draft) return null;
    const { x, y } = this.editorDirections();
    return {
      ...draft,
      x: x.includes(draft.x) ? draft.x : (x[0] ?? 0),
      y: y.includes(draft.y) ? draft.y : (y[0] ?? 0),
    };
  });

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => {
      this.finish(false);
      this.cancelExpansion();
    });
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => {
        const heading = this.heading()?.nativeElement;
        this.titleClipped.set(!!heading && heading.scrollWidth > heading.clientWidth);
        if (this.gesture()) return;
        this.measureModalAutoHeight();
        this.measure(this.readRect());
      });
      observer.observe(this.surface().nativeElement);
      observer.observe(this.header().nativeElement);
      const content = this.scrollContent()?.nativeElement;
      if (content) observer.observe(content);
      const bounds = this.boundsElement();
      const boundsObserver = bounds
        ? new ResizeObserver(() => this.viewportChanged.update((value) => value + 1))
        : undefined;
      if (bounds) boundsObserver?.observe(bounds);
      destroy.onDestroy(() => {
        observer.disconnect();
        boundsObserver?.disconnect();
      });
    });
    afterRenderEffect({
      read: () => {
        const viewport = this.viewportChanged();
        this.options();
        this.rect();
        if (this.gesture() || (this.editor() && this.lastFit?.viewport === viewport)) return;
        untracked(() => this.reconcile());
      },
    });
  }

  focusInitial(): void {
    (this.closeButton() ?? this.surface()).nativeElement.focus({ preventScroll: true });
  }

  protected recordPickup(event: PointerEvent): void {
    this.cancelExpansion();
    this.pickupX = event.clientX - this.surface().nativeElement.getBoundingClientRect().left;
  }

  protected startMove(): void {
    const anchor = this.anchor.getBoundingClientRect();
    const { bounds } = this.constraints();
    this.moveBounds = { ...bounds, left: bounds.left + anchor.left, top: bounds.top + anchor.top };
    const current = this.readRect();
    if (this.expanded && sameRect(current, bounds)) {
      const restored = fitToBounds(this.expanded.before, bounds);
      // CDK applies translation from the original drag rect. Shift its limits by the
      // same amount as the restored window so the pickup stays under the pointer.
      const offset = this.pickupX * (1 - restored.width / current.width);
      this.moveSize = { ...restored, left: current.left + offset, top: current.top };
      this.moveBounds.left -= offset;
      this.setRect(this.moveSize, current);
    }
    this.expanded = undefined;
  }

  protected readonly constrainMove: DragConstrainPosition = (pointer, _, initial, pickup) => {
    const bounds = this.moveBounds;
    const rect = this.moveSize ?? initial;
    const x = pointer.x - pickup.x;
    const y = pointer.y - pickup.y;
    return bounds
      ? {
          x: Math.max(bounds.left, Math.min(x, bounds.left + bounds.width - rect.width)),
          y: Math.max(bounds.top, Math.min(y, bounds.top + bounds.height - rect.height)),
        }
      : { x, y };
  };

  protected endMove(drag: CdkDrag): void {
    const position = this.readRect();
    drag.reset();
    this.setRect(position, position);
    this.moveBounds = undefined;
    this.moveSize = undefined;
  }

  private readRect(): ResizeRect {
    const { width, height, left, top } = this.surface().nativeElement.getBoundingClientRect();
    const anchor = this.anchor.getBoundingClientRect();
    return { left: left - anchor.left, top: top - anchor.top, width, height };
  }

  private constraints(options = this.effective()): ResizeConstraints {
    const anchor = this.anchor.getBoundingClientRect();
    const viewport = this.document.documentElement;
    const example = this.boundsElement()?.getBoundingClientRect();
    const layer =
      example ??
      this.anchor
        .closest(this.kind() === 'popover' ? 'kbq-scrollbar' : '.window-layer')
        ?.getBoundingClientRect();
    const inset = this.boundsInset() ?? 12;
    const left = (example?.left ?? Math.max(0, layer?.left ?? 0)) + inset;
    const top = (example?.top ?? Math.max(0, layer?.top ?? 0)) + inset;
    const right =
      (example?.right ?? Math.min(viewport.clientWidth, layer?.right ?? viewport.clientWidth)) -
      inset;
    const bottom =
      (example?.bottom ?? Math.min(viewport.clientHeight, layer?.bottom ?? viewport.clientHeight)) -
      inset;
    return {
      ...options.limits,
      axes: options.axes,
      alignment: this.resizeAlignment(),
      fixedSide:
        this.kind() === 'popover' && this.keepAnchor()
          ? oppositeSide[this.popoverSide()]
          : undefined,
      aspectRatio: this.aspectRatio(),
      bounds: {
        left: left - anchor.left,
        top: top - anchor.top,
        width: Math.max(1, right - left),
        height: Math.max(1, bottom - top),
      },
    };
  }

  private reconcile(): void {
    const current = this.readRect();
    if (!current.width || !current.height) return;
    this.measure(current);
    const limits = this.options().limits;
    const viewport = this.viewportChanged();
    if (this.lastFit?.limits === limits && this.lastFit.viewport === viewport) return;
    this.lastFit = { limits, viewport };
    if (this.kind() === 'modal' && !this.rect()) {
      this.measureModalAutoHeight();
      return;
    }
    const constraints = this.constraints();
    const { bounds } = constraints;
    if (this.expanded) {
      const next = this.expandedRect(this.expanded, bounds);
      if (!sameRect(current, next)) this.setRect(next, current);
      return;
    }
    if (constraints.alignment) {
      const next = fitAlignedResize(this.rect() ?? current, {
        ...constraints,
        alignment: constraints.alignment,
      });
      if (!sameRect(current, next)) this.setRect(next, current);
      return;
    }
    // Keep an anchored popup's position relative to its trigger, even when it scrolls out of view.
    const anchored = this.kind() === 'popover';
    const [lastX, lastY] = directionFor(this.lastHandle ?? this.corner(), 'both');
    const [placementX, placementY] =
      anchored && this.keepAnchor() ? directionFor(this.popoverSide(), 'both') : [0, 0];
    const x = placementX || lastX;
    const y = placementY || lastY;
    const nearX = x < 0 ? current.left + current.width : current.left;
    const nearY = y < 0 ? current.top + current.height : current.top;
    const horizontalSpace =
      anchored && nearX > bounds.left && nearX < bounds.left + bounds.width
        ? x < 0
          ? nearX - bounds.left
          : bounds.left + bounds.width - nearX
        : bounds.width;
    const verticalSpace =
      anchored && nearY > bounds.top && nearY < bounds.top + bounds.height
        ? y < 0
          ? nearY - bounds.top
          : bounds.top + bounds.height - nearY
        : bounds.height;
    const widthLimit = Math.min(horizontalSpace, constraints.maxWidth ?? Infinity);
    const heightLimit = Math.min(verticalSpace, constraints.maxHeight ?? Infinity);
    const ratio = constraints.aspectRatio;
    const width = ratio
      ? boundedSize(current.width, {
          min: Math.max(constraints.minWidth, constraints.minHeight * ratio),
          max: Math.min(widthLimit, heightLimit * ratio),
        })
      : boundedSize(current.width, {
          min: Math.min(constraints.minWidth, widthLimit),
          max: widthLimit,
        });
    const height = ratio
      ? width / ratio
      : boundedSize(current.height, {
          min: Math.min(constraints.minHeight, heightLimit),
          max: heightLimit,
        });
    const left = current.left + (x < 0 ? current.width - width : 0);
    const top = current.top + (y < 0 ? current.height - height : 0);
    const next = {
      left: anchored
        ? left
        : Math.max(bounds.left, Math.min(left, bounds.left + bounds.width - width)),
      top: anchored
        ? top
        : Math.max(bounds.top, Math.min(top, bounds.top + bounds.height - height)),
      width,
      height,
    };
    if (!sameRect(current, next)) this.setRect(next, current);
  }

  private measure(rect: ResizeRect): void {
    this.headerHeight.set(this.header().nativeElement.offsetHeight);
    this.measured.update((previous) => (sameRect(previous, rect) ? previous : rect));
    const viewport = this.bodyScrollbar()?.getNativeElement();
    this.bodyScrollable.set(
      !!viewport &&
        !this.compact() &&
        (viewport.scrollWidth > viewport.clientWidth ||
          viewport.scrollHeight > viewport.clientHeight),
    );
  }

  private measureModalAutoHeight(): void {
    if (this.kind() !== 'modal') return;
    const content = this.scrollContent()?.nativeElement;
    if (!content || this.rect()) return;
    const headerHeight = this.header().nativeElement.getBoundingClientRect().height;
    this.modalAutoHeight.set(Math.ceil(headerHeight + content.getBoundingClientRect().height));
  }

  private snapshot(): LayoutSnapshot {
    return {
      rect: this.rect(),
      anchorWidth: this.anchorWidth(),
      anchorHeight: this.anchorHeight(),
      lastFit: this.lastFit,
    };
  }

  private restore(layout: LayoutSnapshot): void {
    // Refit only if the viewport or limits changed since this layout was captured.
    this.lastFit = layout.lastFit;
    this.rect.set(layout.rect);
    this.anchorHeight.set(layout.anchorHeight);
    this.anchorWidth.set(layout.anchorWidth);
  }

  private setRect(next: ResizeRect, start: ResizeRect): void {
    this.cancelExpansion();
    const kind = this.kind();
    if (
      this.anchorWidth() === null &&
      (kind === 'modal' || (kind === 'popover' && this.popoverSide() === 'left'))
    ) {
      // The left-positioned popover is attached by its right edge, but rect uses a left origin.
      this.anchorWidth.set(this.anchor.getBoundingClientRect().width);
    }
    if (kind === 'modal' && this.anchorHeight() === null) {
      this.anchorHeight.set(start.height);
    }
    this.rect.set(next);
  }

  protected cursor(handle: ResizeHandle): string {
    const gesture = this.gesture();
    if (gesture) return gesture.cursor;
    const rect = this.dimensions();
    if (rect) return cursorFor(rect, handle, this.constraints());
    const [x, y] = directionFor(handle, this.effective().axes);
    return x && y ? (x === y ? 'nwse-resize' : 'nesw-resize') : x ? 'ew-resize' : 'ns-resize';
  }

  protected startResize(event: PointerEvent, handle: ResizeHandle): void {
    if (event.button === 0) event.preventDefault();
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      this.editor() ||
      this.document.documentElement.hasAttribute('data-window-resize-active')
    )
      return;
    this.interruptExpansion();
    const target = event.currentTarget as HTMLElement;
    const start = this.readRect();
    const options = this.options();
    const constraints = this.constraints(options);
    const cursor = cursorFor(start, handle, constraints);
    this.suppressClick = false;
    this.lastPointerTarget = target;
    if (cursor === 'not-allowed') return;

    target.setPointerCapture(event.pointerId);
    this.gesture.set({
      pointerId: event.pointerId,
      target,
      handle,
      start,
      options,
      constraints,
      cursor,
      handles: this.handles(),
      corner: this.corner(),
      layout: this.snapshot(),
      originX: event.clientX,
      originY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
    });
    const root = this.document.documentElement;
    root.setAttribute('data-window-resize-active', '');
    root.style.setProperty('--window-resize-active-cursor', cursor);
    this.document.addEventListener('keydown', this.cancelOnEscape, true);
    this.document.addEventListener('keydown', this.resizeModifiersChanged);
    this.document.addEventListener('keyup', this.resizeModifiersChanged);
    const dialog = target.closest('dialog');
    dialog?.addEventListener('cancel', this.cancelOnEscape);
    this.cursorCleanup = () => {
      root.removeAttribute('data-window-resize-active');
      root.style.removeProperty('--window-resize-active-cursor');
      this.document.removeEventListener('keydown', this.cancelOnEscape, true);
      this.document.removeEventListener('keydown', this.resizeModifiersChanged);
      this.document.removeEventListener('keyup', this.resizeModifiersChanged);
      dialog?.removeEventListener('cancel', this.cancelOnEscape);
    };
  }

  protected moveResize(event: PointerEvent): void {
    const gesture = this.gesture();
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const dx = event.clientX - gesture.originX;
    const dy = event.clientY - gesture.originY;
    if (!dx && !dy && !this.suppressClick) return;
    this.suppressClick = true;
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    this.updateResize(gesture, event);
  }

  private readonly resizeModifiersChanged = (event: KeyboardEvent): void => {
    const gesture = this.gesture();
    if (
      gesture &&
      this.suppressClick &&
      !event.repeat &&
      (event.key === 'Shift' || event.key === 'Alt')
    ) {
      this.updateResize(gesture, event);
    }
  };

  private updateResize(gesture: Gesture, { shiftKey, altKey }: MouseEvent | KeyboardEvent): void {
    const { start, handle, options, constraints, originX, originY, lastX, lastY } = gesture;
    const effective: ResizeConstraints =
      shiftKey && constraints.axes === 'both'
        ? {
            ...constraints,
            aspectRatio: constraints.aspectRatio ?? start.width / start.height,
            alignment:
              altKey && handle.includes('-') && !constraints.fixedSide && !constraints.alignment
                ? 'center'
                : constraints.alignment,
          }
        : constraints;
    const { alignment } = effective;
    // Both sides of a centered axis move, so the grabbed side follows the pointer.
    gesture.previous = resolveResize(
      start,
      handle,
      (lastX - originX) * (alignment ? 2 : 1),
      (lastY - originY) * (alignment === 'center' ? 2 : 1),
      effective,
      options.gridStep,
      options.snapPoints,
      gesture.previous,
    );
    const { rect: next, snapped } = gesture.previous;
    this.snapActive.set(snapped);
    this.setRect(next, start);
    const cursor = cursorFor(next, handle, effective);
    if (cursor === gesture.cursor) return;
    gesture.cursor = cursor;
    this.document.documentElement.style.setProperty('--window-resize-active-cursor', cursor);
  }

  protected endResize(event: PointerEvent, commit: boolean): void {
    if (this.gesture()?.pointerId === event.pointerId) this.finish(commit);
  }

  protected toggleMaximize(event: MouseEvent): void {
    if (!this.maximizeOnDoubleClick() || this.gesture() || this.editor()) return;
    event.preventDefault();
    this.toggleExpansion('both');
  }

  protected expandResize(event: MouseEvent, handle: ResizeHandle): void {
    if (!this.expandOnDoubleClick() || this.gesture() || this.editor()) return;
    event.preventDefault();
    if (!event.altKey) this.toggleExpansion(handle);
    else if (handle.includes('-')) this.toggleExpansion('both');
    else this.toggleExpansion(handle === 'left' || handle === 'right' ? 'width' : 'height');
  }

  private expandedRect({ before, targets }: Expansion, bounds: ResizeRect): ResizeRect {
    let rect = fitToBounds(before, bounds);
    for (const target of targets) rect = expandToBounds(rect, target, bounds);
    return rect;
  }

  private toggleExpansion(key: ResizeHandle | ResizeAxes): void {
    const start = this.readRect();
    const { bounds } = this.constraints();
    // Replay the active expansions from a single compact rectangle, in any order.
    const before = this.expanded?.before ?? start;
    const targets = new Set(this.expanded?.targets);
    if (key === 'both' && targets.has('width') && targets.has('height')) {
      targets.delete('width');
      targets.delete('height');
    } else if ((key === 'width' || key === 'height') && targets.has('both')) {
      targets.delete('both');
      targets.add(key === 'width' ? 'height' : 'width');
    } else if (targets.has(key)) {
      targets.delete(key);
    } else {
      // A click on a side already covered by an expanded corner must not pin it.
      if (sameRect(start, expandToBounds(start, key, bounds))) return;
      targets.add(key);
    }
    const next = this.expandedRect({ before, targets }, bounds);
    this.expanded = targets.size ? { before, targets } : undefined;
    if (sameRect(start, next)) return;
    this.setRect(next, start);
    this.announce(next);
    this.animateExpansion(start, next);
  }

  private interruptExpansion(): void {
    if (!this.expansion) return;
    const current = this.readRect();
    this.setRect(current, current);
  }

  private animateExpansion(start: ResizeRect, next: ResizeRect): void {
    const window = this.document.defaultView;
    const surface = this.surface().nativeElement;
    if (!window || typeof surface.animate !== 'function') return;

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches) return;

    const style = window.getComputedStyle(surface);
    const time = style.getPropertyValue('--resize-expand-duration').trim();
    const duration = Number.parseFloat(time) * (time.endsWith('ms') ? 1 : 1000);
    if (!(duration > 0)) return;

    const easing = style.getPropertyValue('--resize-expand-easing').trim();
    const animation = surface.animate(
      [start, next].map(({ left, top, width, height }) => ({
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      })),
      { duration, easing },
    );
    this.expansion = animation;
    const motionChanged = (): void => {
      if (preference.matches) animation.cancel();
    };
    const clear = (): void => {
      preference.removeEventListener('change', motionChanged);
      if (this.expansion === animation) this.expansion = undefined;
    };
    preference.addEventListener('change', motionChanged);
    void animation.finished.then(clear, clear);
  }

  private cancelExpansion(): void {
    this.expansion?.cancel();
    this.expansion = undefined;
  }

  private finish(commit: boolean): void {
    const gesture = this.gesture();
    if (!gesture) return;
    this.gesture.set(null);
    this.snapActive.set(null);
    this.cursorCleanup?.();
    this.cursorCleanup = undefined;
    if (gesture.target.hasPointerCapture(gesture.pointerId))
      gesture.target.releasePointerCapture(gesture.pointerId);

    if (!commit) {
      this.suppressClick = true;
      this.restore(gesture.layout);
      return;
    }
    if (!this.suppressClick) return;
    const next = this.rect();
    if (!next || sameRect(gesture.start, next)) this.restore(gesture.layout);
    else this.commit(next, gesture.start, gesture.handle);
  }

  private readonly cancelOnEscape = (event: Event): void => {
    if (event.type === 'keydown' && (event as KeyboardEvent).key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.finish(false);
  };

  private resizeWithKey(event: KeyboardEvent, handle: ResizeHandle): void {
    const start = this.readRect();
    const constraints = this.constraints();
    const grid = event.key !== 'Home' && event.key !== 'End' ? this.effective().gridStep : 0;
    const delta = keyDelta(event.key, event.shiftKey, start, handle, constraints, grid);
    if (!delta) return;
    event.preventDefault();
    this.commit(resizeFrom(start, handle, ...delta, constraints, grid), start, handle);
  }

  protected transformWithKey(event: KeyboardEvent): void {
    if (this.editor() || this.gesture() || event.ctrlKey || event.metaKey) return;
    if (this.kind() === 'modal' && event.key === 'Tab' && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      const firstAction = this.sizeButton() ?? this.closeButton() ?? this.surface();
      firstAction.nativeElement.focus({ preventScroll: true });
      return;
    }
    const canResize = this.handles().length > 0;
    const canMove = this.movable();
    const direction = moveDirections[event.key];
    if (canMove && direction && !event.altKey) {
      event.preventDefault();
      const [x, y] = direction;
      if (this.expanded?.targets.has('both')) return;
      this.expanded = undefined;
      const step = event.shiftKey ? resizeLargeStep : resizeStep;
      const start = this.readRect();
      const { bounds } = this.constraints();
      this.setRect(
        {
          ...start,
          left: Math.max(
            bounds.left,
            Math.min(start.left + x * step, bounds.left + bounds.width - start.width),
          ),
          top: Math.max(
            bounds.top,
            Math.min(start.top + y * step, bounds.top + bounds.height - start.height),
          ),
        },
        start,
      );
      return;
    }
    if (!canResize || (event.altKey && (!canMove || !direction))) return;
    if (event.altKey) event.preventDefault();
    if (this.showSizeEditor() && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      this.openEditor(event);
      return;
    }
    const corner = this.corner();
    const [vertical, horizontal] = corner.split('-') as [ResizeSide, ResizeSide];
    const handle = direction ? corner : this.effective().axes === 'height' ? vertical : horizontal;
    this.resizeWithKey(event, handle);
  }

  private commit(next: ResizeRect, start: ResizeRect, handle: ResizeHandle): void {
    if (sameRect(start, next)) return;
    this.setRect(next, start);
    this.expanded =
      this.maximizeOnDoubleClick() && sameRect(next, this.constraints().bounds)
        ? { targets: new Set(['both']), before: start }
        : undefined;
    this.lastHandle = handle;
    this.announce(next);
  }

  private announce(rect: ResizeRect): void {
    this.announcement.set(
      `Размер окна «${this.title()}» — ${Math.round(rect.width)} на ${Math.round(rect.height)} пикселей.`,
    );
  }

  protected openEditor(event: Event, handle: ResizeHandle = this.corner()): void {
    if (!this.showSizeEditor() || this.gesture() || this.editor()) return;
    if (
      (event as MouseEvent).detail &&
      this.suppressClick &&
      event.currentTarget === this.lastPointerTarget
    ) {
      this.suppressClick = false;
      return;
    }
    const start = this.readRect();
    const [x, y] = directionFor(handle, this.effective().axes);
    const layout = this.snapshot();
    this.setRect(start, start);
    this.editor.set({
      trigger: event.currentTarget as HTMLElement,
      x,
      y,
      layout,
    });
    this.editorOpened.emit();
    afterNextRender(
      () =>
        this.editorForm()
          ?.nativeElement.querySelector<HTMLElement>('input:not(:disabled)')
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  protected toggleEditor(event: Event): void {
    if (this.editor()) this.finishEditor('cancel', true, this.sizeButton()?.nativeElement);
    else this.openEditor(event);
  }

  protected updateEditor(axis: 'width' | 'height', value: number | null): void {
    this.editor.update((editor) => editor && { ...editor, [axis]: value });
  }

  protected editorRange(axis: 'width' | 'height') {
    const editor = this.editorValues();
    const start = this.dimensions();
    if (!editor || !start) return { min: 1, max: 1 };
    const options = this.effective();
    const limits = this.editorSettingsActions()?.limits() ?? options.limits;
    return resizeRange(
      start,
      axis,
      axis === 'width' ? editor.x : editor.y,
      this.constraints({ ...options, limits }),
      this.kind() === 'popover',
    );
  }

  protected editorSize(axis: 'width' | 'height', range: { min: number; max: number }) {
    const draft = this.editor()?.[axis];
    return draft === undefined ? boundedSize(this.dimensions()?.[axis] ?? range.min, range) : draft;
  }

  protected selectAnchor(axis: 'x' | 'y', direction: Direction): void {
    this.editor.update((editor) => editor && { ...editor, [axis]: direction });
  }

  protected applyEditor(): void {
    const editor = this.editorValues();
    if (!editor || (editor.x && editor.width === null) || (editor.y && editor.height === null))
      return;
    const actions = this.editorSettingsActions();
    const options = actions ? actions.save() : this.effective();
    if (!options) return;
    const start = this.readRect();
    const horizontal = editor.x < 0 ? 'left' : 'right';
    const vertical = editor.y < 0 ? 'top' : 'bottom';
    const handle =
      editor.x && editor.y
        ? (`${vertical}-${horizontal}` as const)
        : editor.x
          ? horizontal
          : vertical;
    const width = this.editorSize('width', this.editorRange('width')) ?? start.width;
    const height = this.editorSize('height', this.editorRange('height')) ?? start.height;
    const dx = editor.x * (width - start.width);
    const dy = editor.y * (height - start.height);
    const next = resizeFrom(start, handle, dx, dy, this.constraints(options));
    this.commit(next, start, handle);
    this.finishEditor('apply', sameRect(start, next));
  }

  protected resetEditor(): void {
    this.editorSettingsActions()?.reset();
    this.restore({ rect: null, anchorHeight: null, anchorWidth: null });
    this.lastHandle = undefined;
    this.finishEditor('apply');
    afterNextRender(() => this.announce(this.readRect()), { injector: this.injector });
  }

  protected closeEditor(): void {
    this.finishEditor('cancel', true);
  }

  private finishEditor(
    result: 'cancel' | 'apply',
    restore = false,
    focusOverride?: HTMLElement,
  ): void {
    const editor = this.editor();
    if (!editor) return;
    if (restore) this.restore(editor.layout);
    this.editor.set(null);
    this.editorClosed.emit(result);
    const target = focusOverride ?? editor.trigger;
    afterNextRender(
      () => {
        const focusTarget =
          target.isConnected && target.getAttribute('aria-hidden') !== 'true'
            ? target
            : (this.sizeButton() ?? this.closeButton())?.nativeElement;
        focusTarget?.focus({
          preventScroll: true,
        });
      },
      { injector: this.injector },
    );
  }

  protected closeFromEscape(event: Event): void {
    if (this.editor()) {
      event.preventDefault();
      event.stopPropagation();
      this.closeEditor();
    } else if (this.kind() !== 'modal') {
      event.stopPropagation();
      this.closed.emit();
    }
  }
}

function sameRect(a: ResizeRect | null, b: ResizeRect): boolean {
  return (
    !!a &&
    Math.abs(a.left - b.left) < 0.02 &&
    Math.abs(a.top - b.top) < 0.02 &&
    Math.abs(a.width - b.width) < 0.02 &&
    Math.abs(a.height - b.height) < 0.02
  );
}
