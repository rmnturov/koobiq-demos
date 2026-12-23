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
import { KbqFormFieldModule } from '@koobiq/components/form-field';
import { KbqIconModule } from '@koobiq/components/icon';
import { KbqInputModule } from '@koobiq/components/input';
import { KbqScrollbar } from '@koobiq/components/scrollbar';
import { KbqSelectModule } from '@koobiq/components/select';
import {
  boundedSize,
  cursorFor,
  directionFor,
  fitAlignedResize,
  keyDelta,
  resizeFrom,
  resizeLargeStep,
  resizeRange,
  resizeStep,
  type Direction,
  type ResizeAlignment,
  type ResizeAxes,
  type ResizeConstraints,
  type ResizeCorner,
  type ResizeHandle,
  type ResizeLimits,
  type ResizeRect,
  type ResizeSide,
  type ResizeZones,
} from './resize-geometry';

export type ResizeOptions = {
  zones: ResizeZones;
  axes: ResizeAxes;
  limits: ResizeLimits;
  grid: boolean;
  cornerVisibility: 'always' | 'hover' | 'focus-within' | 'hover-or-focus';
};

type Gesture = {
  pointerId: number;
  target: HTMLElement;
  handle: ResizeHandle;
  start: ResizeRect;
  originX: number;
  originY: number;
  lastX: number;
  lastY: number;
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
  width: number | null;
  height: number | null;
  layout: LayoutSnapshot;
};

type LayoutSnapshot = {
  rect: ResizeRect | null;
  anchorWidth: number | null;
  anchorHeight: number | null;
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
    KbqScrollbar,
    KbqSelectModule,
    NgTemplateOutlet,
  ],
  templateUrl: './resize-window.html',
  styleUrl: './resize-window.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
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
  readonly resizeAlignment = input<ResizeAlignment>();
  readonly cornerTemplate = input<TemplateRef<unknown>>();
  readonly editorSettings = input<TemplateRef<unknown>>();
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
  protected readonly effective = computed(() => this.gesture()?.options ?? this.options());
  protected readonly editor = signal<SizeEditor | null>(null);
  protected readonly announcement = signal('');
  protected readonly measured = signal<ResizeRect | null>(null);
  protected readonly dimensions = computed(() => this.rect() ?? this.measured());
  protected readonly headerHeight = signal(0);
  protected readonly compact = computed(
    () => (this.dimensions()?.height ?? 0) < this.headerHeight() + 32,
  );
  protected readonly bodyScrollable = signal(false);
  protected readonly movable = computed(
    () => this.kind() === 'nonmodal' || (this.kind() === 'modal' && this.modalDraggable()),
  );

  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly anchor = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly header = viewChild.required<ElementRef<HTMLElement>>('header');
  private readonly scrollContent = viewChild<ElementRef<HTMLElement>>('scrollContent');
  private readonly bodyScrollbar = viewChild(KbqScrollbar);
  private readonly closeButton = viewChild.required('close', {
    read: ElementRef<HTMLButtonElement>,
  });
  private readonly sizeButton = viewChild('sizeButton', { read: ElementRef<HTMLButtonElement> });
  private readonly editorForm = viewChild<ElementRef<HTMLFormElement>>('editorForm');
  private suppressClick = false;
  private lastPointerTarget?: HTMLElement;
  private lastHandle?: ResizeHandle;
  private cursorCleanup?: () => void;
  private lastFit?: { limits: ResizeLimits; viewport: number };
  private moveBounds?: ResizeRect;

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
    return this.movable() ? 'Изменить размер или переместить окно' : 'Изменить размер окна';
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
    destroy.onDestroy(() => this.finish(false));
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => {
        if (this.gesture()) return;
        this.measureModalAutoHeight();
        this.measure(this.readRect());
      });
      observer.observe(this.surface().nativeElement);
      observer.observe(this.header().nativeElement);
      const content = this.scrollContent()?.nativeElement;
      if (content) observer.observe(content);
      destroy.onDestroy(() => observer.disconnect());
    });
    afterRenderEffect({
      read: () => {
        this.viewportChanged();
        this.options();
        this.rect();
        if (this.gesture() || this.editor()) return;
        untracked(() => this.reconcile());
      },
    });
  }

  focusInitial(): void {
    this.closeButton().nativeElement.focus({ preventScroll: true });
  }

  protected startMove(): void {
    const anchor = this.anchor.getBoundingClientRect();
    const bounds = this.constraints().bounds;
    this.moveBounds = {
      ...bounds,
      left: bounds.left + anchor.left + (this.document.defaultView?.scrollX ?? 0),
      top: bounds.top + anchor.top + (this.document.defaultView?.scrollY ?? 0),
    };
  }

  protected readonly constrainMove: DragConstrainPosition = (pointer, _, rect, pickup) => {
    const bounds = this.moveBounds;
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
  }

  private readRect(): ResizeRect {
    const { width, height, left, top } = this.surface().nativeElement.getBoundingClientRect();
    const anchor = this.anchor.getBoundingClientRect();
    return { left: left - anchor.left, top: top - anchor.top, width, height };
  }

  private constraints(options = this.effective()): ResizeConstraints {
    const anchor = this.anchor.getBoundingClientRect();
    const viewport = this.document.documentElement;
    const layer = this.anchor
      .closest(this.kind() === 'popover' ? 'kbq-scrollbar' : '.window-layer')
      ?.getBoundingClientRect();
    const left = Math.max(12, (layer?.left ?? 0) + 12);
    const top = Math.max(12, (layer?.top ?? 0) + 12);
    const right = Math.min(viewport.clientWidth, layer?.right ?? viewport.clientWidth) - 12;
    const bottom = Math.min(viewport.clientHeight, layer?.bottom ?? viewport.clientHeight) - 12;
    return {
      ...options.limits,
      axes: options.axes,
      alignment: this.resizeAlignment(),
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
    if (constraints.alignment) {
      const next = fitAlignedResize(this.rect() ?? current, {
        ...constraints,
        alignment: constraints.alignment,
      });
      if (!sameRect(current, next)) this.setRect(next, current);
      return;
    }
    const [x, y] = directionFor(this.lastHandle ?? this.corner(), 'both');
    // Keep an anchored popup's position relative to its trigger, even when it scrolls out of view.
    const anchored = this.kind() === 'popover';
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
    const width = boundedSize(current.width, {
      min: Math.min(constraints.minWidth, widthLimit),
      max: widthLimit,
    });
    const height = boundedSize(current.height, {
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
        (viewport.scrollHeight > viewport.clientHeight ||
          viewport.scrollWidth > viewport.clientWidth),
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
    };
  }

  private restore(layout: LayoutSnapshot): void {
    this.rect.set(layout.rect);
    this.anchorHeight.set(layout.anchorHeight);
    this.anchorWidth.set(layout.anchorWidth);
  }

  private setRect(next: ResizeRect, start: ResizeRect): void {
    if (this.kind() === 'modal' && this.anchorHeight() === null) {
      this.anchorWidth.set(this.anchor.getBoundingClientRect().width);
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
    const dialog = target.closest('dialog');
    dialog?.addEventListener('cancel', this.cancelOnEscape);
    this.cursorCleanup = () => {
      root.removeAttribute('data-window-resize-active');
      root.style.removeProperty('--window-resize-active-cursor');
      this.document.removeEventListener('keydown', this.cancelOnEscape, true);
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
    const next = this.resizeFromPointer(gesture, event.clientX, event.clientY);
    this.setRect(next, gesture.start);
    const cursor = cursorFor(
      next,
      gesture.handle,
      gesture.constraints,
      event.clientX - gesture.lastX,
      event.clientY - gesture.lastY,
    );
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    gesture.cursor = cursor;
    this.document.documentElement.style.setProperty('--window-resize-active-cursor', cursor);
  }

  protected endResize(event: PointerEvent, commit: boolean): void {
    if (this.gesture()?.pointerId === event.pointerId) this.finish(commit);
  }

  private finish(commit: boolean): void {
    const gesture = this.gesture();
    if (!gesture) return;
    this.gesture.set(null);
    this.cursorCleanup?.();
    this.cursorCleanup = undefined;
    if (gesture.target.hasPointerCapture(gesture.pointerId))
      gesture.target.releasePointerCapture(gesture.pointerId);

    if (!this.suppressClick) return;
    if (!commit) {
      this.restore(gesture.layout);
      return;
    }
    const next = this.resizeFromPointer(
      gesture,
      gesture.lastX,
      gesture.lastY,
      gesture.options.grid ? resizeStep : 0,
    );
    if (sameRect(gesture.start, next)) this.restore(gesture.layout);
    else this.commit(next, gesture.start, gesture.handle);
  }

  private resizeFromPointer(gesture: Gesture, x: number, y: number, grid = 0): ResizeRect {
    const { alignment } = gesture.constraints;
    // Both sides of a centered axis move, so the grabbed side follows the pointer.
    return resizeFrom(
      gesture.start,
      gesture.handle,
      (x - gesture.originX) * (alignment ? 2 : 1),
      (y - gesture.originY) * (alignment === 'center' ? 2 : 1),
      gesture.constraints,
      grid,
    );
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
    const delta = keyDelta(event.key, event.shiftKey, start, handle, constraints);
    if (!delta) return;
    event.preventDefault();
    const grid =
      this.effective().grid && event.key !== 'Home' && event.key !== 'End' ? resizeStep : 0;
    this.commit(resizeFrom(start, handle, ...delta, constraints, grid), start, handle);
  }

  protected transformWithKey(event: KeyboardEvent): void {
    if (this.editor() || this.gesture() || event.ctrlKey || event.metaKey) return;
    const canResize = this.handles().length > 0;
    if (this.movable() && (event.altKey || !canResize)) {
      const direction = moveDirections[event.key];
      if (direction) {
        event.preventDefault();
        const [x, y] = direction;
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
      }
      return;
    }
    if (!canResize || event.altKey) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openEditor(event);
      return;
    }
    const corner = this.corner();
    const [vertical, horizontal] = corner.split('-') as [ResizeSide, ResizeSide];
    const handle = moveDirections[event.key]
      ? corner
      : this.effective().axes === 'height'
        ? vertical
        : horizontal;
    this.resizeWithKey(event, handle);
  }

  private commit(next: ResizeRect, start: ResizeRect, handle: ResizeHandle): void {
    if (sameRect(start, next)) return;
    this.setRect(next, start);
    this.lastHandle = handle;
    this.announce(next);
  }

  private announce(rect: ResizeRect): void {
    this.announcement.set(
      `Размер окна «${this.title()}» — ${Math.round(rect.width)} на ${Math.round(rect.height)} пикселей.`,
    );
  }

  protected openEditor(event: Event, handle: ResizeHandle = this.corner()): void {
    if (this.gesture() || this.editor()) return;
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
      width: Math.round(start.width),
      height: Math.round(start.height),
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
    return resizeRange(start, axis, axis === 'width' ? editor.x : editor.y, this.constraints());
  }

  protected selectAnchor(axis: 'x' | 'y', direction: Direction): void {
    this.editor.update((editor) => editor && { ...editor, [axis]: direction });
  }

  protected applyEditor(): void {
    const editor = this.editorValues();
    if (!editor || (editor.x && editor.width === null) || (editor.y && editor.height === null))
      return;
    const start = this.readRect();
    const horizontal = editor.x < 0 ? 'left' : 'right';
    const vertical = editor.y < 0 ? 'top' : 'bottom';
    const handle =
      editor.x && editor.y
        ? (`${vertical}-${horizontal}` as const)
        : editor.x
          ? horizontal
          : vertical;
    const dx = editor.x * ((editor.width ?? start.width) - start.width);
    const dy = editor.y * ((editor.height ?? start.height) - start.height);
    const next = resizeFrom(start, handle, dx, dy, this.constraints());
    this.commit(next, start, handle);
    this.finishEditor('apply', sameRect(start, next));
  }

  protected resetEditor(): void {
    this.lastFit = undefined;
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
        (target.isConnected ? target : this.sizeButton()?.nativeElement)?.focus({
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
