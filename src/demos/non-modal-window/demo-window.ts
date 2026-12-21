import { CdkDrag, CdkDragHandle, Point } from '@angular/cdk/drag-drop';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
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
import { dragOffset, readPosition, savePosition } from './window-position';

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
  readonly initialPosition = input<Point>();
  readonly positionKey = input<string>();
  private readonly drag = viewChild.required(CdkDrag);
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
  protected readonly titleId = computed(() => `window-title-${this.kind()}-${this.id()}`);
  readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');

  protected readonly field = viewChild('field', { read: ElementRef<HTMLInputElement> });
  private readonly cancel = viewChild('cancel', { read: ElementRef<HTMLButtonElement> });

  constructor() {
    afterNextRender(() => {
      const key = this.positionKey();
      const position = (key ? readPosition(key) : undefined) ?? this.initialPosition();
      if (position) {
        const dialog = this.dialog().nativeElement;
        const bounds = dialog.closest('.windows')!.getBoundingClientRect();
        this.drag().setFreeDragPosition(
          dragOffset(position, bounds, dialog.getBoundingClientRect()),
        );
      }
      const target = this.field() ?? this.cancel() ?? this.dialog();
      target.nativeElement.focus({ preventScroll: true });
    });
  }

  protected rememberPosition(): void {
    const key = this.positionKey();
    if (!key) return;
    const dialog = this.dialog().nativeElement;
    const bounds = dialog.closest('.windows')!.getBoundingClientRect();
    const rect = dialog.getBoundingClientRect();
    savePosition(key, { x: rect.left - bounds.left, y: rect.top - bounds.top });
  }
}
