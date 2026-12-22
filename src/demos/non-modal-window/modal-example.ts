import { ChangeDetectionStrategy, Component, inject, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KbqButtonModule } from '@koobiq/components/button';
import {
  KBQ_MODAL_DATA,
  KbqModalBody,
  KbqModalFooter,
  KbqModalRef,
  KbqModalService,
  KbqModalTitle,
  ModalSize,
} from '@koobiq/components/modal';
import { DemoWindow } from './demo-window';
import { WindowBounds } from './window-bounds';
import { WindowGroup } from './window-group';

export function injectModalLauncher(level: 1 | 2) {
  const modal = inject(KbqModalService);
  const injector = inject(Injector);
  return (event: Event) => {
    // WebKit does not always focus a button when clicked. Modal restores the previous focus.
    if (event.currentTarget instanceof HTMLElement) {
      event.currentTarget.focus({ preventScroll: true });
    }
    modal.open({
      injector,
      kbqComponent: ModalExample,
      data: level,
      kbqSize: level === 1 ? ModalSize.Medium : ModalSize.Small,
      kbqStyle: { maxWidth: 'calc(100% - 16px)' },
    });
  };
}

@Component({
  selector: 'app-modal-example',
  imports: [DemoWindow, WindowBounds, KbqButtonModule, KbqModalTitle, KbqModalBody, KbqModalFooter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kbq-modal-title>{{ nested ? 'Второе модальное окно' : 'Модальное окно' }}</kbq-modal-title>
    <kbq-modal-body>
      @if (nested) {
        Немодальные окна, открытые отсюда, закроются вместе со вторым модальным окном.
      } @else {
        Пока второе модальное окно открыто, это окно и его дочерние окна недоступны.
      }
    </kbq-modal-body>
    <kbq-modal-footer>
      <button
        #firstLauncher
        kbq-button
        color="contrast"
        cdkFocusInitial
        (click)="open('child', $event)"
      >
        Открыть немодальное окно
      </button>
      @if (!nested) {
        <button kbq-button (click)="openNestedModal($event)">Открыть второе модальное окно</button>
      }
    </kbq-modal-footer>
    <!-- Children stay in the modal's focus trap, outside its scrolling body. -->
    <div appWindowBounds>
      @for (item of windows(); track item.id) {
        <app-demo-window
          [id]="item.id"
          [kind]="item.kind"
          [layer]="item.layer"
          [offset]="item.offset"
          (activated)="activate(item.id)"
          (closed)="close(item, $event)"
        />
      }
    </div>
  `,
  styles: `
    kbq-modal-footer {
      flex-wrap: wrap;
    }

    .windows {
      z-index: 2;
    }
  `,
})
class ModalExample extends WindowGroup {
  protected override readonly allowMultiple = ['child'] as const;
  protected readonly nested = inject(KBQ_MODAL_DATA) === 2;
  protected readonly openNestedModal = injectModalLauncher(2);

  constructor() {
    super();
    // The exit transform would position fixed children relative to the shrinking modal.
    inject(KbqModalRef)
      .beforeClose.pipe(takeUntilDestroyed())
      .subscribe(() => this.windows.set([]));
  }
}
