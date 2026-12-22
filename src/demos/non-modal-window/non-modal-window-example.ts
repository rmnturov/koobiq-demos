import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { DemoWindow, WindowKind } from './demo-window';
import { WindowGroup } from './window-group';

@Component({
  selector: 'non-modal-window-example',
  imports: [DemoWindow, KbqButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="example" role="group" aria-label="Немодальные окна">
      <div class="actions">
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
        <span class="hint kbq-text-compact">Переключить фокус <kbd>F6</kbd></span>
      </div>
      <div class="windows">
        @for (item of windows(); track item.id) {
          <app-demo-window
            [id]="item.id"
            [kind]="item.kind"
            [layer]="item.layer"
            [offset]="0"
            [compact]="true"
            [initialPosition]="item.kind === 'simple' ? { x: 0.5, y: 0.34 } : { x: 0.94, y: 0.96 }"
            [autoFocus]="!!item.launcher"
            (activated)="activate(item.id)"
            (closed)="close(item, $event)"
          />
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
      display: flex;
      flex-direction: column;
      height: 400px;
      box-sizing: border-box;
      isolation: isolate;
      overflow: hidden;
      border: 1px solid var(--kbq-line-contrast-less);
      border-radius: var(--kbq-size-m);
      background: var(--kbq-background-bg-secondary);
    }

    .actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--kbq-size-m);
      padding: var(--kbq-size-l);
      border-bottom: 1px solid var(--kbq-line-contrast-less);
      background: var(--kbq-background-bg);
    }

    .hint {
      display: inline-flex;
      align-items: center;
      gap: var(--kbq-size-s);
      margin-inline-start: auto;
      color: var(--kbq-foreground-contrast-secondary);
    }

    kbd {
      padding-inline: var(--kbq-size-xs);
      border: 1px solid var(--kbq-line-contrast-less);
      border-radius: var(--kbq-size-xxs);
      font: inherit;
    }

    .windows {
      position: relative;
      flex: 1;
      min-height: 0;
      margin: var(--kbq-size-l);
      --demo-window-width: 352px;
    }
  `,
})
export class NonModalWindowExample extends WindowGroup implements OnInit {
  protected override readonly singleInstance: readonly WindowKind[] = ['simple', 'grip'];

  ngOnInit(): void {
    // The initial example must not steal focus from the surrounding article.
    this.open('simple');
  }
}
