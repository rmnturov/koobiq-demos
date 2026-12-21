import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { DemoWindow, WindowKind } from './demo-window';

interface OpenWindow {
  id: number;
  kind: WindowKind;
  layer: number;
  offset: number;
  initialNote?: string;
}

@Component({
  selector: 'app-non-modal-window',
  host: {
    '(focusin)': 'rememberFocus($event)',
    '(document:keydown.f6)': 'switchArea($event, 1)',
    '(document:keydown.shift.f6)': 'switchArea($event, -1)',
  },
  imports: [DemoWindow, KbqButtonModule, KbqMarkdown],
  templateUrl: './non-modal-window.demo.html',
  styleUrl: './non-modal-window.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NonModalWindowDemo {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly lastFocus = new WeakMap<HTMLElement, HTMLElement>();
  private readonly dialogs = viewChildren(DemoWindow);
  private readonly simple = viewChild.required('simple', { read: ElementRef<HTMLButtonElement> });
  private readonly form = viewChild.required('form', { read: ElementRef<HTMLButtonElement> });
  private readonly long = viewChild.required('long', { read: ElementRef<HTMLButtonElement> });
  private readonly grip = viewChild.required('grip', { read: ElementRef<HTMLButtonElement> });
  private readonly padding = viewChild.required('padding', { read: ElementRef<HTMLButtonElement> });
  private nextId = 2;
  private topLayer = 1;
  protected savedNote = '';
  protected readonly windows = signal<OpenWindow[]>([
    { id: 1, kind: 'simple', layer: 1, offset: 0 },
  ]);
  protected readonly articleText = `# Немодальное окно

Немодальное окно открывается поверх страницы без затемнения фона. Пока окно открыто, со страницей можно работать. Например, можно открыть форму заметки, прокрутить статью и скопировать в форму фрагмент текста.

## Работа с несколькими окнами

При загрузке страницы открыто одно простое окно. Остальные окна открываются поверх него.

Чтобы вывести окно на передний план, нажмите на его видимую часть или переведите в него фокус с клавиатуры. Остальные окна сохраняют положение, введенные данные и место прокрутки.

Нажатие за пределами окна оставляет его открытым. Простое окно и окно со свойствами файла закрываются крестиком в правом верхнем углу. В примере **Длинный текст** для этого есть кнопка **Закрыть** под текстом.

## Повторное открытие

Для одной заметки можно открыть одну форму и одно окно подтверждения удаления. Оба окна могут быть открыты одновременно. Кнопки **Форма с рукояткой** и **За верхний отступ** остаются доступными.

Повторное нажатие на кнопку выводит соответствующее окно на передний план и возвращает фокус на последний активный элемент внутри него. Окно сохраняет положение на экране и место в порядке обхода с клавиатуры. В форме сохраняется введенный текст. Если окно закрыто, кнопка открывает новое.

Информационные окна можно открывать несколько раз. Например, в двух окнах **Длинный текст** можно читать разные части статьи.

## Перетаскивание

Окно можно перетащить мышью или пальцем в пределах видимой области страницы. При наведении на область перетаскивания курсор принимает форму ладони.

- **Простое окно** и **Длинный текст** можно перетаскивать за всю шапку. Кнопка закрытия в простом окне исключена из области перетаскивания.
- **Форма с рукояткой** перемещается только за вертикальную рукоятку слева от заголовка. Текст заголовка можно выделить.

У окон без шапки есть два варианта перетаскивания.

- **За рукоятку**. В окне со свойствами файла нужно потянуть за горизонтальную полоску по центру верхнего края. При наведении и нажатии полоска меняет цвет.
- **За верхний отступ**. В окне подтверждения удаления можно потянуть за свободную область над текстом по всей ширине окна. Видимой рукоятки нет.

## Прокрутка страницы и окна

При прокрутке страницы окно остается на том же месте на экране. Если перетащить его к краю экрана, можно читать статью и сверяться с содержимым окна.

В примере **Длинный текст** прокручивается только текст между шапкой и кнопкой **Закрыть**. Если часть текста скрыта сверху, под шапкой появляется тень. Если текст продолжается ниже, тень видна над футером. В середине текста видны обе тени.

Когда прокрутка доходит до начала или конца текста, страница остается на месте. Чтобы прокрутить страницу, переместите курсор за пределы окна.

## Фокус

При открытии фокус переходит в окно. В форме он попадает в поле **Текст заметки**, в окне подтверждения удаления — на кнопку **Отмена**. В остальных примерах фокус получает само окно.

Фокус свободно переходит между окнами и страницей. Если фокус переходит на кнопку под окном, она остается под ним. Чтобы увидеть кнопку, можно отодвинуть окно.

При закрытии окна фокус возвращается на кнопку, которая его открыла. Для окна, открытого при загрузке страницы, это кнопка **Простое окно**.

## Управление с клавиатуры

Клавиша Tab переводит фокус с кнопок группы **С шапкой** на элементы окон в порядке открытия, затем на кнопки группы **Без шапки**. Сочетание Shift+Tab меняет направление. Вывод окна на передний план сохраняет этот порядок.

Клавиша F6 переключает фокус между страницей и окнами в порядке их открытия. В каждом окне и на странице фокус возвращается на элемент, на котором он был в прошлый раз. Например, если вы перешли из поля заметки на страницу, то при возврате в форму сможете сразу продолжить ввод.

| Клавиша | Действие |
| --- | --- |
| Esc | Закрывает окно с фокусом и возвращает фокус на кнопку открытия. Если фокус на странице, все окна остаются открытыми. |
| F6 | Переводит фокус со страницы в первое открытое окно, затем в следующее. Из последнего окна возвращает фокус на страницу. |
| Shift+F6 | Переводит фокус со страницы в последнее открытое окно, затем в предыдущее. Из первого окна возвращает фокус на страницу. |

## Сохранение и удаление заметки

Кнопка **Сохранить** закрывает форму и сохраняет текст до перезагрузки страницы. При следующем открытии формы в поле появится сохраненный текст. Кнопка **Отмена**, крестик и клавиша Esc закрывают форму без сохранения.

В окне подтверждения кнопка **Удалить** удаляет сохраненную заметку и закрывает окно. Кнопка **Отмена** и клавиша Esc закрывают окно и оставляют заметку без изменений. Если форма открыта, текст в поле сохраняется даже после удаления заметки.

## Совместная работа с модальным окном

Окна, открытые со страницы, остаются под затемнением модального окна. До его закрытия страница и ее окна недоступны. После закрытия модального окна фокус возвращается на элемент, который его открыл.

Если немодальное окно открыли из модального, оно становится дочерним. Его можно перемещать над затемнением и продолжать работу с родительским окном. Фокус можно переключать между ними, в том числе клавишей F6. Страница при этом остается недоступной.

Клавиша Esc в дочернем окне закрывает его и возвращает фокус на кнопку вызова в родительском окне. При закрытии родительского окна закрываются и все его дочерние окна.`;

  private areaOf(target: HTMLElement): HTMLElement {
    return target.closest<HTMLElement>('[role="dialog"]') ?? this.host;
  }

  protected rememberFocus(event: FocusEvent): void {
    if (event.target instanceof HTMLElement) {
      this.lastFocus.set(this.areaOf(event.target), event.target);
    }
  }

  protected switchArea(event: Event, step: 1 | -1): void {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof HTMLElement)) return;
    if (target !== this.host.ownerDocument.body && !this.host.contains(target)) return;

    // DOM order stays stable as focus changes the stacking order.
    const areas = [this.host, ...this.dialogs().map((window) => window.dialog().nativeElement)];
    if (areas.length === 1) return;

    event.preventDefault();
    const current = areas.indexOf(this.areaOf(target));
    const next = areas[(current + step + areas.length) % areas.length];
    this.focusArea(next);
  }

  private focusArea(area: HTMLElement): void {
    const fallback = area === this.host ? this.simple().nativeElement : area;
    (this.lastFocus.get(area) ?? fallback).focus();
  }

  protected open(kind: WindowKind): void {
    // WebKit can activate a launcher without focusing it first.
    this.lastFocus.set(this.host, this[kind]().nativeElement);
    if (kind === 'form' || kind === 'padding') {
      const existing = this.windows().find((item) => item.kind === kind);
      if (existing) {
        this.activate(existing.id);
        // A second activation can arrive before the first render moves focus inside.
        const dialog = this.dialogs().find((window) => window.id() === existing.id);
        if (dialog) this.focusArea(dialog.dialog().nativeElement);
        return;
      }
    }

    const id = this.nextId++;
    const layer = ++this.topLayer;
    const offset = ((id - 1) % 5) * 48;
    // Deleting the saved note must not overwrite the open form's draft.
    const initialNote = kind === 'form' ? this.savedNote : undefined;
    this.windows.update((items) => [...items, { id, kind, layer, offset, initialNote }]);
  }

  protected activate(id: number): void {
    if (this.windows().some((item) => item.id === id && item.layer === this.topLayer)) return;
    const layer = ++this.topLayer;
    this.windows.update((items) =>
      items.map((item) => (item.id === id ? { ...item, layer } : item)),
    );
  }

  protected close({ id, kind }: OpenWindow, event: Event): void {
    // Keyboard activation needs a visible focus target. Pointer clicks should keep the page in place.
    this[kind]().nativeElement.focus({
      preventScroll: event instanceof MouseEvent && event.detail > 0,
    });
    this.windows.update((items) => items.filter((item) => item.id !== id));
  }
}
