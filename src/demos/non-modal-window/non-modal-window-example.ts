import { Point } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqOverflowShadowContainer, KbqOverflowShadowTop } from '@koobiq/components/core';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { KbqScrollbar } from '@koobiq/components/scrollbar';
import { DemoWindow, WindowKind } from './demo-window';
import { WindowBounds } from './window-bounds';
import { WindowGroup } from './window-group';

@Component({
  selector: 'non-modal-window-example',
  imports: [
    DemoWindow,
    WindowBounds,
    KbqButtonModule,
    KbqMarkdown,
    KbqOverflowShadowContainer,
    KbqOverflowShadowTop,
    KbqScrollbar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="example" role="group" aria-label="Немодальные окна">
      <div class="actions" [kbqOverflowShadowTop]="overflow">
        <button
          #firstLauncher
          kbq-button
          type="button"
          aria-haspopup="dialog"
          (click)="open('simple', $event)"
        >
          С шапкой
        </button>
        <button kbq-button type="button" aria-haspopup="dialog" (click)="open('grip', $event)">
          Без шапки
        </button>
        <button
          kbq-button
          type="button"
          aria-haspopup="dialog"
          (click)="open('form', $event, savedNote)"
        >
          Форма
        </button>
      </div>
      <div class="workspace">
        <kbq-scrollbar
          #overflow="kbqOverflowShadowContainer"
          kbqOverflowShadowContainer
          kbqScrollbarMode="hover"
          role="region"
          tabindex="0"
          aria-label="Статья о немодальных окнах"
        >
          <article>
            <kbq-markdown [markdownText]="articleText" />
          </article>
        </kbq-scrollbar>
        @for (item of windows(); track item.id) {
          <div appWindowBounds scope="parent" [insets]="item.kind === 'form' ? formInsets : {}">
            <app-demo-window
              [id]="item.id"
              [kind]="item.kind"
              [layer]="item.layer"
              [offset]="0"
              [compact]="true"
              [allowOutside]="item.kind === 'grip'"
              [initialPosition]="positions[item.kind]"
              [initialNote]="item.initialNote ?? ''"
              [autoFocus]="!!item.launcher"
              (noteChanged)="savedNote = $event"
              (activated)="activate(item.id)"
              (closed)="close(item, $event)"
            />
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      max-width: 640px;
      margin-inline: auto;
      color: var(--kbq-foreground-contrast);
    }

    .example {
      container-type: inline-size;
      display: flex;
      flex-direction: column;
      height: 400px;
      box-sizing: border-box;
      isolation: isolate;
      overflow: hidden;
      border: 1px solid var(--kbq-line-contrast-less);
      border-radius: var(--kbq-size-m);
      background: var(--kbq-background-bg);
    }

    .actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--kbq-size-s);
      padding: var(--kbq-size-l);
      z-index: 1;
    }

    @container (max-width: 308px) {
      .actions {
        padding-block: var(--kbq-size-s);
        row-gap: var(--kbq-size-xxs);
      }
    }

    .workspace {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow: clip;
    }

    kbq-scrollbar {
      height: 100%;
    }

    article {
      --kbq-md-typography-md-h1-font-weight: 700;
      --kbq-md-typography-md-h2-font-weight: 700;
      padding: 0 var(--kbq-size-xxl) 80px;
    }

    .windows {
      --demo-window-width: 352px;
    }
  `,
})
export class NonModalWindowExample extends WindowGroup implements OnInit {
  protected savedNote = '';
  protected readonly formInsets = { top: 16, right: 16, bottom: 16, left: 16 };
  protected readonly positions: Partial<Record<WindowKind, Point>> = {
    simple: { x: 0.5, y: 0.82 },
    grip: { x: 0.94, y: 0.96 },
    form: { x: 0.08, y: 0.5 },
  };

  protected readonly articleText = `# Немодальные окна

Пока немодальное окно открыто, вы можете работать со страницей и другими окнами.

## Расположение окон

При прокрутке статьи окна остаются на месте. Чтобы прочитать текст под окном, вы можете перетащить окно в сторону.

Окна могут перекрывать друг друга. Окно выходит на передний план при нажатии на его видимую часть.

## Работа с заметкой

При нажатии **Форма** открывается окно для ввода заметки. Вы можете перетащить форму за рукоятку слева от заголовка.

В поле **Текст заметки** вы можете ввести текст или вставить скопированный фрагмент статьи.

### Возврат к черновику

Если вы снова нажмете **Форма**, уже открытое окно с заметкой выйдет на передний план и получит фокус. Введенный текст останется в поле.

### Сохранение и отмена изменений

При нажатии **Сохранить** форма закрывается. Текст заметки сохраняется до перезагрузки страницы.

При нажатии **Отмена** форма закрывается без сохранения изменений.`;

  ngOnInit(): void {
    // The initial example must not steal focus from the surrounding article.
    this.open('simple');
  }
}
