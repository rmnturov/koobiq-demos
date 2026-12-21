import { ChangeDetectionStrategy, Component, ElementRef, signal, viewChild } from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqFormFieldModule } from '@koobiq/components/form-field';
import { KbqInputModule } from '@koobiq/components/input';
import { DemoWindow, WindowKind } from './demo-window';

interface OpenWindow {
  id: number;
  kind: WindowKind;
  layer: number;
  offset: number;
}

@Component({
  selector: 'app-non-modal-window',
  imports: [DemoWindow, KbqButtonModule, KbqFormFieldModule, KbqInputModule],
  templateUrl: './non-modal-window.demo.html',
  styleUrl: './non-modal-window.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NonModalWindowDemo {
  private readonly simple = viewChild.required('simple', { read: ElementRef<HTMLButtonElement> });
  private readonly form = viewChild.required('form', { read: ElementRef<HTMLButtonElement> });
  private readonly long = viewChild.required('long', { read: ElementRef<HTMLButtonElement> });
  private readonly grip = viewChild.required('grip', { read: ElementRef<HTMLButtonElement> });
  private readonly padding = viewChild.required('padding', { read: ElementRef<HTMLButtonElement> });
  private nextId = 2;
  private topLayer = 1;
  protected readonly windows = signal<OpenWindow[]>([
    { id: 1, kind: 'simple', layer: 1, offset: 0 },
  ]);
  protected readonly marks = Array.from({ length: 16 }, (_, index) => index * 160);
  protected count = 0;

  protected open(kind: WindowKind): void {
    const id = this.nextId++;
    const layer = ++this.topLayer;
    const offset = ((id - 1) % 5) * 48;
    this.windows.update((items) => [...items, { id, kind, layer, offset }]);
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
