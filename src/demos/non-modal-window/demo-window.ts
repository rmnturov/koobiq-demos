import { _IdGenerator, InputModalityDetector } from '@angular/cdk/a11y';
import { CdkDrag, CdkDragHandle, DragConstrainPosition, Point } from '@angular/cdk/drag-drop';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { KbqButtonModule } from '@koobiq/components/button';
import {
  KbqOverflowShadowBottom,
  KbqOverflowShadowContainer,
  KbqOverflowShadowTop,
} from '@koobiq/components/core';
import { KbqDlModule } from '@koobiq/components/dl';
import { KbqFormFieldModule } from '@koobiq/components/form-field';
import { KbqIconModule } from '@koobiq/components/icon';
import { KbqInputModule } from '@koobiq/components/input';
import { KbqScrollbar } from '@koobiq/components/scrollbar';
import {
  overflowLimits,
  overflowOffset,
  readPosition,
  relativePosition,
  savePosition,
} from './window-position';

export const incidentId = '1042';

export type WindowKind = 'simple' | 'form' | 'long' | 'grip' | 'padding' | 'child' | 'incident';

@Component({
  selector: 'app-demo-window',
  imports: [
    CdkDrag,
    CdkDragHandle,
    KbqButtonModule,
    KbqDlModule,
    KbqIconModule,
    KbqFormFieldModule,
    KbqInputModule,
    KbqOverflowShadowBottom,
    KbqOverflowShadowContainer,
    KbqOverflowShadowTop,
    KbqScrollbar,
  ],
  templateUrl: './demo-window.html',
  styleUrl: './demo-window.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DemoWindow {
  readonly id = input.required<number>();
  readonly kind = input.required<WindowKind>();
  readonly layer = input.required<number>();
  readonly offset = input.required<number>();
  /** Fractions of the available travel on each axis, from 0 to 1. */
  readonly initialPosition = input<Point>();
  readonly allowOutside = input(false);
  // Only the in-bounds position is persisted. Disabling overflow brings the
  // window back to its nearest edge without changing the saved preference.
  protected readonly outside = linkedSignal({
    source: this.allowOutside,
    computation: () => ({ x: 0, y: 0 }),
  });
  readonly positionKey = input<string>();
  protected readonly position = signal<Point | undefined>(undefined);
  private readonly inputModality = inject(InputModalityDetector);
  protected readonly modality = toSignal(this.inputModality.modalityChanged, {
    initialValue: this.inputModality.mostRecentModality,
  });
  private readonly drag = viewChild.required(CdkDrag);
  private readonly viewport = viewChild('overflow', { read: ElementRef<HTMLElement> });
  readonly compact = input(false);
  readonly autoFocus = input(true);
  readonly rememberLastFocus = input(true);
  private lastFocus?: HTMLElement;
  readonly initialNote = input('');
  readonly noteChanged = output<string>();
  readonly activated = output<void>();
  readonly closed = output<Event>();
  protected readonly headerless = computed(
    () => this.kind() === 'grip' || this.kind() === 'padding',
  );
  protected readonly titles = {
    simple: 'Простое окно',
    incident: `Инцидент № ${incidentId}`,
    child: 'Немодальное окно',
    form: 'Форма',
    long: 'Длинный текст',
    grip: 'Свойства файла',
    padding: 'Удалить заметку?',
  };
  protected readonly titleId = inject(_IdGenerator).getId('window-title-');
  readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');

  protected readonly field = viewChild('field', { read: ElementRef<HTMLInputElement> });
  private readonly cancel = viewChild('cancel', { read: ElementRef<HTMLButtonElement> });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const key = this.positionKey();
      const dialog = this.dialog().nativeElement;
      const saved = key
        ? readPosition(
            key,
            dialog.closest('.windows')!.getBoundingClientRect(),
            dialog.getBoundingClientRect(),
          )
        : undefined;
      this.position.set(saved ?? this.initialPosition());
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => {
          const { x, y } = this.outside();
          if (!x && !y) return;
          const limits = this.measureOverflow();
          this.outside.set({
            x: Math.max(-limits.left, Math.min(x, limits.right)),
            y: Math.max(-limits.top, Math.min(y, limits.bottom)),
          });
        });
        observer.observe(dialog);
        destroyRef.onDestroy(() => observer.disconnect());
      }
      const viewport = this.viewport()?.nativeElement;
      if (viewport && typeof ResizeObserver !== 'undefined') {
        destroyRef.onDestroy(keepEndVisible(viewport));
      }
      if (this.autoFocus()) this.initialFocusTarget().focus({ preventScroll: true });
    });
  }

  private initialFocusTarget(): HTMLElement {
    return (this.field() ?? this.cancel() ?? this.dialog()).nativeElement;
  }

  protected onFocusIn(event: FocusEvent): void {
    this.lastFocus =
      this.rememberLastFocus() && event.target instanceof HTMLElement ? event.target : undefined;
    this.activated.emit();
  }

  focusOnReturn(): void {
    const dialog = this.dialog().nativeElement;
    const target = this.rememberLastFocus() ? this.lastFocus : this.initialFocusTarget();
    if (
      target &&
      dialog.contains(target) &&
      !target.closest('[hidden], [inert], [aria-disabled="true"]')
    ) {
      target.focus();
      // The browser can ignore focus() on a disabled or hidden control.
      if (dialog.contains(dialog.ownerDocument.activeElement)) return;
    }
    dialog.focus();
  }

  private measureOverflow() {
    const dialog = this.dialog().nativeElement;
    const handle = dialog.querySelector('.cdk-drag-handle')!;
    const close = handle.matches('header') ? dialog.querySelector('.close') : null;
    return overflowLimits(
      dialog.getBoundingClientRect(),
      handle.getBoundingClientRect(),
      close?.getBoundingClientRect(),
    );
  }

  private dragBounds!: DOMRect;

  protected startDrag(): void {
    const bounds = this.dialog().nativeElement.closest('.windows')!.getBoundingClientRect();
    if (!this.allowOutside()) {
      this.dragBounds = bounds;
      return;
    }
    const { left, right, top, bottom } = this.measureOverflow();
    this.dragBounds = new DOMRect(
      bounds.left - left,
      bounds.top - top,
      bounds.width + left + right,
      bounds.height + top + bottom,
    );
  }

  protected readonly constrain: DragConstrainPosition = (pointer, _, rect, pickup) => {
    const bounds = this.dragBounds;
    return {
      x: Math.max(bounds.left, Math.min(pointer.x - pickup.x, bounds.right - rect.width)),
      y: Math.max(bounds.top, Math.min(pointer.y - pickup.y, bounds.bottom - rect.height)),
    };
  };

  protected rememberPosition(): void {
    const dialog = this.dialog().nativeElement;
    const bounds = dialog.closest('.windows')!.getBoundingClientRect();
    const rect = dialog.getBoundingClientRect();
    const point = relativePosition(bounds, rect, this.position());
    if (this.allowOutside()) this.outside.set(overflowOffset(bounds, rect));
    // Hand off from CDK's temporary pixel translation to responsive CSS placement.
    this.drag().reset();
    this.position.set(point);
    const key = this.positionKey();
    if (key) savePosition(key, point);
  }
}

function keepEndVisible(viewport: HTMLElement): () => void {
  let atEnd = false;
  let width = viewport.clientWidth;
  let height = viewport.clientHeight;
  const rememberEnd = () => {
    // Scroll anchoring can emit a scroll before ResizeObserver sees reflowed text.
    if (viewport.clientWidth !== width || viewport.clientHeight !== height) return;
    atEnd = viewport.scrollTop > 0 && viewport.scrollHeight - height - viewport.scrollTop <= 1;
  };
  const observer = new ResizeObserver(() => {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    if (atEnd) viewport.scrollTop = viewport.scrollHeight;
  });
  viewport.addEventListener('scroll', rememberEnd);
  observer.observe(viewport);
  return () => {
    observer.disconnect();
    viewport.removeEventListener('scroll', rememberEnd);
  };
}
