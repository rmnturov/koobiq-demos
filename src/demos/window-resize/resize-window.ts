import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqIconModule } from '@koobiq/components/icon';
import { ResizeEdge, ResizeMode, ResizeRect, resizeFrom } from './resize-geometry';

type Gesture = {
  edge: ResizeEdge;
  pointerId: number;
  x: number;
  y: number;
  start: ResizeRect;
  offsetX: number;
  offsetY: number;
};

@Component({
  selector: 'app-resize-window',
  imports: [KbqButtonModule, KbqIconModule],
  templateUrl: './resize-window.html',
  styleUrl: './resize-window.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResizeWindow {
  readonly mode = input.required<ResizeMode>();
  readonly title = input.required<string>();
  readonly kind = input.required<'nonmodal' | 'modal' | 'popover'>();
  readonly closed = output<void>();

  protected readonly sides: readonly ResizeEdge[] = ['top', 'right', 'bottom', 'left'];
  protected readonly corner: readonly ResizeEdge[] = ['corner'];
  protected readonly rect = signal<ResizeRect | null>(null);

  private readonly anchor = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('close');
  private gesture?: Gesture;

  focusClose(): void {
    this.closeButton().nativeElement.focus({ preventScroll: true });
  }

  protected startResize(event: PointerEvent, edge: ResizeEdge): void {
    if (!event.isPrimary || event.button !== 0) return;

    const handle = event.currentTarget as HTMLElement;
    const start = this.surface().nativeElement.getBoundingClientRect();
    const anchor = this.anchor.getBoundingClientRect();
    this.gesture = {
      edge,
      pointerId: event.pointerId,
      x: event.clientX - anchor.left,
      y: event.clientY - anchor.top,
      start,
      offsetX: start.left - anchor.left,
      offsetY: start.top - anchor.top,
    };
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
  }

  protected moveResize(event: PointerEvent): void {
    const gesture = this.gesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    const anchor = this.anchor.getBoundingClientRect();
    const viewport = this.anchor.ownerDocument.documentElement;
    const next = resizeFrom(
      gesture.start,
      gesture.edge,
      event.clientX - anchor.left - gesture.x,
      event.clientY - anchor.top - gesture.y,
      { width: viewport.clientWidth, height: viewport.clientHeight },
    );
    this.rect.set({
      ...next,
      left: gesture.offsetX + next.left - gesture.start.left,
      top: gesture.offsetY + next.top - gesture.start.top,
    });
  }

  protected endResize(event: PointerEvent): void {
    if (this.gesture?.pointerId === event.pointerId) this.gesture = undefined;
  }

  protected closeFromEscape(event: Event): void {
    if (this.kind() === 'modal') return;
    event.stopPropagation();
    this.closed.emit();
  }
}
