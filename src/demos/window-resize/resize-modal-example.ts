import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { defaultCornerVisibility, type ResizeOptions, ResizeWindow } from './resize-window';

@Component({
  selector: 'app-resize-modal-example',
  imports: [KbqButtonModule, KbqMarkdown, ResizeWindow],
  templateUrl: './resize-modal-example.html',
  styleUrl: './resize-modal-example.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResizeModalExample {
  readonly topCentered = input(false);
  protected readonly open = signal(false);
  protected readonly options: ResizeOptions = {
    zones: 'both',
    axes: 'both',
    limits: { minWidth: 224, minHeight: 160 },
    gridStep: 0,
    snapPoints: { widths: [], heights: [], sizes: [] },
    cornerVisibility: defaultCornerVisibility,
  };
  protected readonly text = computed(
    () => `Модальное окно можно подстроить под задачу. Если текст переносится на слишком короткие строки, увеличьте ширину. Если нужно видеть больше абзацев одновременно, увеличьте высоту.

При уменьшении окна длинное содержимое прокручивается внутри него. Заголовок и кнопка закрытия остаются на месте.

${
  this.topCentered()
    ? 'Окно остаётся по центру у верхнего края. При изменении ширины боковые стороны двигаются симметрично, а высота меняется за нижний край.'
    : 'Окно можно переместить за свободную часть шапки и расположить там, где его удобнее читать.'
} После закрытия фокус возвращается к кнопке открытия.`,
  );

  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required('trigger', { read: ElementRef<HTMLButtonElement> });
  private readonly window = viewChild(ResizeWindow);

  protected openModal(dialog: HTMLDialogElement): void {
    this.trigger().nativeElement.focus({ preventScroll: true });
    dialog.showModal();
    this.open.set(true);
    afterNextRender(() => this.window()?.focusInitial(), { injector: this.injector });
  }

  protected modalClosed(): void {
    this.open.set(false);
    this.trigger().nativeElement.focus({ preventScroll: true });
  }
}
