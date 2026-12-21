import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqModalBody, KbqModalFooter, KbqModalRef, KbqModalTitle } from '@koobiq/components/modal';
import { DemoWindow } from './demo-window';
import { WindowGroup } from './window-group';

@Component({
  selector: 'app-modal-example',
  imports: [DemoWindow, KbqButtonModule, KbqModalTitle, KbqModalBody, KbqModalFooter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kbq-modal-title>Модальное окно</kbq-modal-title>
    <kbq-modal-body>
      Можно открыть несколько дочерних окон. Они закроются вместе с модальным окном.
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
    </kbq-modal-footer>
    <!-- Children stay in the modal's focus trap, outside its scrolling body. -->
    <div class="windows">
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
    .windows {
      position: fixed;
      inset: 8px;
      pointer-events: none;
      z-index: 2;
    }
  `,
})
export class ModalExample extends WindowGroup {
  constructor() {
    super();
    // The exit transform would position fixed children relative to the shrinking modal.
    inject(KbqModalRef)
      .beforeClose.pipe(takeUntilDestroyed())
      .subscribe(() => this.windows.set([]));
  }
}
