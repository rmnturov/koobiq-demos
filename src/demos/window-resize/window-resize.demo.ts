import { OverlayContainer } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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
import {
  resizeStep,
  type ResizeAxes,
  type ResizeLimits,
  type ResizeSide,
  type ResizeZones,
} from './resize-geometry';
import {
  articleText,
  modalIntroText,
  modalText,
  nonmodalText,
  popoverText,
} from './window-resize-copy';
import { type ResizeOptions, ResizeWindow } from './resize-window';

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
    NgTemplateOutlet,
    ResizeWindow,
    WindowBounds,
  ],
  templateUrl: './window-resize.demo.html',
  styleUrl: './window-resize.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.show-hit-areas]': 'showHitAreas()' },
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
  private readonly modalEditorSession = signal<{
    options: ResizeOptions;
    restore: () => void;
  } | null>(null);
  protected readonly floatingOptions = computed(
    () => this.modalEditorSession()?.options ?? this.options('both', 'hover-or-focus'),
  );
  protected readonly modalOptions = computed(() => this.options('corner', 'always'));

  private readonly injector = inject(Injector);
  private readonly overlayContainer = inject(OverlayContainer);
  private readonly nonmodal = viewChild<ResizeWindow>('nonmodalWindow');
  private readonly modal = viewChild<ResizeWindow>('modalWindow');
  private readonly popover = viewChild<ResizeWindow>('popoverWindow');
  private restoreOverlays?: () => void;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.restoreOverlays?.());
  }

  private options(
    defaultZones: ResizeZones,
    defaultVisibility: ResizeOptions['cornerVisibility'],
  ): ResizeOptions {
    const zones = this.zones();
    const visibility = this.visibility();
    return {
      zones: zones === 'default' ? defaultZones : zones,
      axes: this.axes(),
      limits: this.limits(),
      gridStep: this.grid() ? resizeStep : 0,
      snapPoints: { widths: [], heights: [], sizes: [] },
      cornerVisibility: visibility === 'default' ? defaultVisibility : visibility,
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

  protected togglePopover(): void {
    this.popoverOpen.update((open) => !open);
    if (!this.popoverOpen()) return;
    this.openPopoverSide.set(this.popoverSide());
    afterNextRender(() => this.popover()?.focusInitial(), { injector: this.injector });
  }
}

function capture<T>(state: WritableSignal<T>): () => void {
  const value = state();
  return () => state.set(value);
}
