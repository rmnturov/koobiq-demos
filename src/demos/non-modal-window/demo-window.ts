import { CdkDrag, CdkDragHandle } from '@angular/cdk/drag-drop';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqFormFieldModule } from '@koobiq/components/form-field';
import { KbqIconModule } from '@koobiq/components/icon';
import { KbqInputModule } from '@koobiq/components/input';

export type WindowKind = 'simple' | 'form' | 'long';

@Component({
  selector: 'app-demo-window',
  imports: [
    CdkDrag,
    CdkDragHandle,
    KbqButtonModule,
    KbqIconModule,
    KbqFormFieldModule,
    KbqInputModule,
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
  readonly activated = output<void>();
  readonly closed = output<Event>();
  readonly applied = output<string>();
  protected readonly titles = { simple: 'Простое окно', form: 'Форма', long: 'Длинный текст' };
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  protected draft = '';

  constructor() {
    afterNextRender(() => {
      if (this.id() !== 1) this.dialog().nativeElement.focus({ preventScroll: true });
    });
  }
}
