import { OverlayContainer } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KbqAccordionModule } from '@koobiq/components/accordion';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqCheckboxModule } from '@koobiq/components/checkbox';
import { KbqFormFieldModule } from '@koobiq/components/form-field';
import { KbqInputModule } from '@koobiq/components/input';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { KbqSelectModule } from '@koobiq/components/select';
import { KbqToggleModule } from '@koobiq/components/toggle';
import { WindowBounds } from '../non-modal-window/window-bounds';
import { MarkdownExampleSlots } from './markdown-example-slots';
import { ResizeModalExample } from './resize-modal-example';
import { ResizePopoverExample } from './resize-popover-example';
import {
  resizeStep,
  type ResizeAxes,
  type ResizeLimits,
  type ResizeSide,
  type ResizeSnapPoints,
  type ResizeZones,
} from './resize-geometry';
import {
  articleExamples,
  articleText,
  modalIntroText,
  modalText,
  nonmodalText,
  popoverText,
} from './window-resize-copy';
import { ResizeWindowExample } from './resize-window-example';
import { defaultCornerVisibility, type ResizeOptions, ResizeWindow } from './resize-window';

@Component({
  selector: 'app-window-resize-demo',
  imports: [
    FormsModule,
    KbqAccordionModule,
    KbqButtonModule,
    KbqCheckboxModule,
    KbqFormFieldModule,
    KbqInputModule,
    KbqMarkdown,
    KbqSelectModule,
    KbqToggleModule,
    MarkdownExampleSlots,
    NgTemplateOutlet,
    ResizeModalExample,
    ResizePopoverExample,
    ResizeWindow,
    ResizeWindowExample,
    WindowBounds,
  ],
  templateUrl: './window-resize.demo.html',
  styleUrl: './window-resize.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.show-hit-areas]': 'showHitAreas()',
    '(document:focusout)': 'onPopoverFocusOut($event)',
  },
})
export class WindowResizeDemo {
  protected readonly zones = signal<ResizeZones | 'default'>('default');
  protected readonly axes = signal<ResizeAxes>('both');
  protected readonly visibility = signal<ResizeOptions['cornerVisibility'] | 'default'>('default');
  protected readonly grid = signal(false);
  protected readonly showHitAreas = signal(false);
  protected readonly customCorner = signal(false);
  protected readonly rtl = signal(false);
  protected readonly nonmodalCentered = signal(false);
  protected readonly openNonmodalCentered = signal(false);
  protected readonly modalCentered = signal(false);
  protected readonly modalDraggable = signal(false);
  protected readonly keepModalPlacement = signal(false);
  protected readonly openModalCentered = signal(false);
  protected readonly longModal = signal(false);
  protected readonly popoverSide = signal<ResizeSide>('bottom');
  protected readonly openPopoverSide = signal<ResizeSide>('bottom');
  protected readonly currentPopoverSide = computed(() =>
    this.popoverOpen() ? this.openPopoverSide() : this.popoverSide(),
  );
  protected readonly articleText = articleText;
  protected readonly articleExamples = articleExamples;
  protected readonly modalText = modalText;
  protected readonly modalIntroText = modalIntroText;
  protected readonly nonmodalText = nonmodalText;
  protected readonly popoverText = popoverText;
  protected readonly keepAnchor = signal(true);
  protected readonly nonmodalOpen = signal(false);
  protected readonly modalOpen = signal(false);
  protected readonly popoverOpen = signal(false);
  protected readonly layerInsets = { top: 56 };
  protected readonly limitFields = [
    { key: 'minWidth', label: 'Мин. ширина' },
    { key: 'maxWidth', label: 'Макс. ширина' },
    { key: 'minHeight', label: 'Мин. высота' },
    { key: 'maxHeight', label: 'Макс. высота' },
  ] as const;
  protected readonly limits = signal<ResizeLimits>({ minWidth: 224, minHeight: 160 });
  protected readonly draftLimits = signal<Record<keyof ResizeLimits, number | null>>({
    minWidth: 224,
    minHeight: 160,
    maxWidth: null,
    maxHeight: null,
  });
  protected readonly limitError = signal('');
  protected readonly draftSnapPoints = signal({ widths: '', heights: '', sizes: '' });
  protected readonly snapPointError = signal('');
  private readonly snapPoints = signal<ResizeSnapPoints>({ widths: [], heights: [], sizes: [] });
  private readonly modalEditorSession = signal<{
    options: ResizeOptions;
    restore: () => void;
  } | null>(null);
  protected readonly floatingOptions = computed(
    () => this.modalEditorSession()?.options ?? this.options('both'),
  );
  protected readonly modalOptions = computed(() => this.options('corner'));

  private readonly injector = inject(Injector);
  private readonly overlayContainer = inject(OverlayContainer);
  private readonly nonmodal = viewChild<ResizeWindow>('nonmodalWindow');
  private readonly modal = viewChild<ResizeWindow>('modalWindow');
  private readonly popover = viewChild<ResizeWindow>('popoverWindow');
  private readonly popoverElement = viewChild('popoverWindow', { read: ElementRef<HTMLElement> });
  private restoreOverlays?: () => void;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.restoreOverlays?.());
  }

  private options(defaultZones: ResizeZones): ResizeOptions {
    const zones = this.zones();
    const visibility = this.visibility();
    return {
      zones: zones === 'default' ? defaultZones : zones,
      axes: this.axes(),
      limits: this.limits(),
      gridStep: this.grid() ? resizeStep : 0,
      snapPoints: this.snapPoints(),
      cornerVisibility: visibility === 'default' ? defaultCornerVisibility : visibility,
    };
  }

  protected selectZones(value: string): void {
    this.zones.set(value as ResizeZones | 'default');
  }

  protected selectAxes(value: string): void {
    this.axes.set(value as ResizeAxes);
  }

  protected selectVisibility(value: string): void {
    this.visibility.set(value as ResizeOptions['cornerVisibility'] | 'default');
  }

  protected updateLimit(key: keyof ResizeLimits, value: number | null): void {
    this.draftLimits.update((limits) => ({ ...limits, [key]: value }));
  }

  protected updateSnapPoints(
    key: keyof ReturnType<typeof this.draftSnapPoints>,
    value: string,
  ): void {
    this.draftSnapPoints.update((points) => ({ ...points, [key]: value }));
    this.snapPointError.set('');
  }

  protected applySnapPoints(): void {
    const draft = this.draftSnapPoints();
    const widths = parseSnapEntries(draft.widths, 1);
    const heights = parseSnapEntries(draft.heights, 1);
    const sizes = parseSnapEntries(draft.sizes, 2);
    if (!widths || !heights || !sizes) {
      this.snapPointError.set('Укажите целые размеры через запятую. Для пар используйте знак ×.');
      return;
    }
    this.snapPointError.set('');
    this.snapPoints.set({
      widths: widths.map(([width]) => width),
      heights: heights.map(([height]) => height),
      sizes: sizes.map(([width, height]) => ({ width, height })),
    });
  }

  protected applyLimits(): void {
    const { minWidth, minHeight, maxWidth, maxHeight } = this.draftLimits();
    if (
      !minWidth ||
      !minHeight ||
      [minWidth, minHeight, maxWidth, maxHeight].some(
        (value) => value !== null && (!Number.isInteger(value) || value < 1),
      )
    ) {
      this.limitError.set('Укажите целые размеры от 1 px.');
      return;
    }
    if (minWidth > (maxWidth ?? Infinity) || minHeight > (maxHeight ?? Infinity)) {
      this.limitError.set('Минимум должен быть меньше максимума или равен ему.');
      return;
    }
    this.limitError.set('');
    this.limits.set({
      minWidth,
      minHeight,
      maxWidth: maxWidth ?? undefined,
      maxHeight: maxHeight ?? undefined,
    });
  }

  protected openNonmodal(): void {
    if (this.nonmodalOpen()) {
      this.nonmodal()?.focusInitial();
      return;
    }
    this.openNonmodalCentered.set(this.nonmodalCentered());
    this.nonmodalOpen.set(true);
    afterNextRender(() => this.nonmodal()?.focusInitial(), { injector: this.injector });
  }

  protected openModal(dialog: HTMLDialogElement, event: Event): void {
    (event.currentTarget as HTMLButtonElement).focus({ preventScroll: true });
    this.openModalCentered.set(this.modalCentered());
    dialog.showModal();
    // CDK overlays must be inside the native dialog to participate in its top layer.
    const container = this.overlayContainer.getContainerElement();
    const parent = container.parentElement;
    if (parent && parent !== dialog) {
      dialog.append(container);
      this.restoreOverlays = () => parent.append(container);
    }
    this.modalOpen.set(true);
    afterNextRender(() => this.modal()?.focusInitial(), { injector: this.injector });
  }

  protected modalClosed(dialog: HTMLDialogElement): void {
    if (dialog.open) return;
    this.modalOpen.set(false);
    this.modalEditorClosed('cancel');
    this.restoreOverlays?.();
    this.restoreOverlays = undefined;
  }

  protected modalEditorOpened(): void {
    const restore = [
      capture(this.zones),
      capture(this.axes),
      capture(this.visibility),
      capture(this.grid),
      capture(this.customCorner),
      capture(this.rtl),
      capture(this.limits),
      capture(this.draftLimits),
      capture(this.limitError),
      capture(this.snapPoints),
      capture(this.draftSnapPoints),
      capture(this.snapPointError),
    ];
    this.modalEditorSession.set({
      options: this.floatingOptions(),
      restore: () => restore.forEach((reset) => reset()),
    });
  }

  protected modalEditorClosed(result: 'cancel' | 'apply'): void {
    if (result === 'cancel') this.modalEditorSession()?.restore();
    this.modalEditorSession.set(null);
  }

  protected togglePopover(event: MouseEvent): void {
    if (this.popoverOpen()) {
      this.popoverOpen.set(false);
      (event.currentTarget as HTMLButtonElement).focus({ preventScroll: true });
      return;
    }
    this.openPopoverSide.set(this.popoverSide());
    this.popoverOpen.set(true);
    afterNextRender(() => this.popover()?.focusInitial(), { injector: this.injector });
  }

  protected onPopoverFocusOut(event: FocusEvent): void {
    const popover = this.popoverElement()?.nativeElement;
    const source = event.target as Node;
    if (!this.popoverOpen() || !popover || !this.containsPopoverFocus(popover, source)) return;

    const next = event.relatedTarget as Node | null;
    if (next) {
      if (!this.containsPopoverFocus(popover, next)) this.popoverOpen.set(false);
      return;
    }

    // Removing a focused editor control can fire focusout before focus is restored inside.
    setTimeout(() => {
      if (
        source.isConnected &&
        popover.isConnected &&
        !this.containsPopoverFocus(popover, popover.ownerDocument.activeElement)
      ) {
        this.popoverOpen.set(false);
      }
    }, 0);
  }

  private containsPopoverFocus(popover: HTMLElement, target: Node | null): boolean {
    if (!target) return false;
    if (popover.contains(target)) return true;

    return Array.from(popover.querySelectorAll('kbq-select[aria-controls]')).some((select) => {
      const panelId = select.getAttribute('aria-controls');
      return panelId && popover.ownerDocument.getElementById(panelId)?.contains(target);
    });
  }
}

function parseSnapEntries(value: string, dimensions: 1 | 2): number[][] | undefined {
  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const result = [];
  for (const entry of entries) {
    const parts = entry.split(/\s*[xх×]\s*/i);
    if (parts.length !== dimensions || parts.some((part) => !/^\d+$/.test(part))) return;
    const sizes = parts.map(Number);
    if (sizes.some((size) => !Number.isSafeInteger(size) || size <= 0)) return;
    result.push(sizes);
  }
  return result;
}

function capture<T>(state: WritableSignal<T>): () => void {
  const value = state();
  return () => state.set(value);
}
