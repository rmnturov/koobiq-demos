import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqRadioModule } from '@koobiq/components/radio';
import { WindowBounds } from '../non-modal-window/window-bounds';
import { ResizeMode } from './resize-geometry';
import { ResizeWindow } from './resize-window';

@Component({
  selector: 'app-window-resize-demo',
  imports: [
    FormsModule,
    KbqButtonModule,
    KbqRadioModule,
    NgTemplateOutlet,
    ResizeWindow,
    WindowBounds,
  ],
  templateUrl: './window-resize.demo.html',
  styleUrl: './window-resize.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WindowResizeDemo {
  protected readonly mode = signal<ResizeMode>('corner');
  protected readonly nonmodalOpen = signal(false);
  protected readonly modalOpen = signal(false);
  protected readonly popoverOpen = signal(false);

  private readonly injector = inject(Injector);
  private readonly nonmodal = viewChild<ResizeWindow>('nonmodalWindow');
  private readonly modal = viewChild<ResizeWindow>('modalWindow');
  private readonly popover = viewChild<ResizeWindow>('popoverWindow');

  protected openNonmodal(): void {
    this.nonmodalOpen.set(true);
    afterNextRender(() => this.nonmodal()?.focusClose(), { injector: this.injector });
  }

  protected openModal(dialog: HTMLDialogElement, event: Event): void {
    (event.currentTarget as HTMLButtonElement).focus({ preventScroll: true });
    dialog.showModal();
    this.modalOpen.set(true);
    afterNextRender(() => this.modal()?.focusClose(), { injector: this.injector });
  }

  protected togglePopover(): void {
    this.popoverOpen.update((open) => !open);
    if (this.popoverOpen()) {
      afterNextRender(() => this.popover()?.focusClose(), { injector: this.injector });
    }
  }
}
