import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { KbqScrollbar } from '@koobiq/components/scrollbar';
import { defaultCornerVisibility, type ResizeOptions, ResizeWindow } from './resize-window';

@Component({
  selector: 'app-resize-popover-example',
  imports: [KbqButtonModule, KbqMarkdown, KbqScrollbar, ResizeWindow],
  templateUrl: './resize-popover-example.html',
  styleUrl: './resize-popover-example.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResizePopoverExample {
  protected readonly open = signal(false);
  protected readonly options: ResizeOptions = {
    zones: 'both',
    axes: 'both',
    limits: { minWidth: 176, minHeight: 128 },
    gridStep: 0,
    snapPoints: { widths: [], heights: [], sizes: [] },
    cornerVisibility: defaultCornerVisibility,
  };
  protected readonly text = `При чтении длинного документа удобно открыть пояснение рядом с тем местом, к которому оно относится. Кнопка в начале документа открывает такое пояснение.

Поповер занимает только часть рабочей области. Документ под ним можно продолжать читать и прокручивать, а пояснение остаётся рядом со своей кнопкой.

Короткое пояснение помещается в небольшом окне, а для длинного может понадобиться больше места. Размер можно подстроить прямо во время чтения.

При расширении окна длинные строки легче прочитать. Если важно оставить больше документа на экране, окно можно сделать уже или ниже.

Положение поповера связано с положением кнопки. Когда кнопка уходит за границу области прокрутки, поповер движется вместе с ней.

Когда пояснение больше не нужно, к чтению можно вернуться с помощью кнопки **Закрыть** или клавиши **Escape**.`;

  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required('trigger', { read: ElementRef<HTMLButtonElement> });
  private readonly closeButton = viewChild('close', { read: ElementRef<HTMLButtonElement> });

  protected toggle(): void {
    if (this.open()) {
      this.closePopover();
      return;
    }

    this.open.set(true);
    afterNextRender(() => this.closeButton()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  protected closePopover(): void {
    this.open.set(false);
    this.trigger().nativeElement.focus({ preventScroll: true });
  }

  protected onFocusOut(event: FocusEvent): void {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
      this.open.set(false);
    }
  }
}
