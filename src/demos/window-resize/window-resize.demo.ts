import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { WindowBounds } from '../non-modal-window/window-bounds';
import { type ResizeAxes, type ResizeLimits, type ResizeZones } from './resize-geometry';
import { type ResizeOptions, ResizeWindow } from './resize-window';

@Component({
  selector: 'app-window-resize-demo',
  imports: [KbqButtonModule, NgTemplateOutlet, ResizeWindow, WindowBounds],
  templateUrl: './window-resize.demo.html',
  styleUrl: './window-resize.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WindowResizeDemo {
  protected readonly zones = signal<ResizeZones | 'default'>('default');
  protected readonly axes = signal<ResizeAxes>('both');
  protected readonly visibility = signal<ResizeOptions['cornerVisibility']>('always');
  protected readonly grid = signal(false);
  protected readonly customCorner = signal(false);
  protected readonly rtl = signal(false);
  protected readonly nonmodalCentered = signal(false);
  protected readonly openNonmodalCentered = signal(false);
  protected readonly modalCentered = signal(false);
  protected readonly openModalCentered = signal(false);
  protected readonly longModal = signal(false);
  protected readonly popoverSide = signal<'top' | 'bottom'>('bottom');
  protected readonly openPopoverSide = signal<'top' | 'bottom'>('bottom');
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
  protected readonly limitError = signal('');
  protected readonly floatingOptions = computed(() => this.options('both'));
  protected readonly modalOptions = computed(() => this.options('corner'));

  private readonly injector = inject(Injector);
  private readonly nonmodal = viewChild<ResizeWindow>('nonmodalWindow');
  private readonly modal = viewChild<ResizeWindow>('modalWindow');
  private readonly popover = viewChild<ResizeWindow>('popoverWindow');

  private options(defaultZones: ResizeZones): ResizeOptions {
    const zones = this.zones();
    return {
      zones: zones === 'default' ? defaultZones : zones,
      axes: this.axes(),
      limits: this.limits(),
      grid: this.grid(),
      cornerVisibility: this.visibility(),
    };
  }

  protected selectZones(value: string): void {
    this.zones.set(value as ResizeZones | 'default');
  }

  protected selectAxes(value: string): void {
    this.axes.set(value as ResizeAxes);
  }

  protected selectVisibility(value: string): void {
    this.visibility.set(value as ResizeOptions['cornerVisibility']);
  }

  protected applyLimits(event: SubmitEvent): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const number = (key: keyof ResizeLimits) => {
      const value = data.get(key);
      return value ? Number(value) : undefined;
    };
    const minWidth = number('minWidth');
    const minHeight = number('minHeight');
    const maxWidth = number('maxWidth');
    const maxHeight = number('maxHeight');
    if (
      !minWidth ||
      !minHeight ||
      minWidth > (maxWidth ?? Infinity) ||
      minHeight > (maxHeight ?? Infinity)
    ) {
      this.limitError.set('Минимум должен быть меньше максимума или равен ему.');
      return;
    }
    this.limitError.set('');
    this.limits.set({ minWidth, minHeight, maxWidth, maxHeight });
  }

  protected openNonmodal(): void {
    if (this.nonmodalOpen()) {
      this.nonmodal()?.focusClose();
      return;
    }
    this.openNonmodalCentered.set(this.nonmodalCentered());
    this.nonmodalOpen.set(true);
    afterNextRender(() => this.nonmodal()?.focusClose(), { injector: this.injector });
  }

  protected openModal(dialog: HTMLDialogElement, event: Event): void {
    (event.currentTarget as HTMLButtonElement).focus({ preventScroll: true });
    this.openModalCentered.set(this.modalCentered());
    dialog.showModal();
    this.modalOpen.set(true);
    afterNextRender(() => this.modal()?.focusClose(), { injector: this.injector });
  }

  protected togglePopover(): void {
    this.popoverOpen.update((open) => !open);
    if (!this.popoverOpen()) return;
    this.openPopoverSide.set(this.popoverSide());
    afterNextRender(() => this.popover()?.focusClose(), { injector: this.injector });
  }
}
