import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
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
  imports: [DemoWindow, KbqButtonModule],
  templateUrl: './non-modal-window.demo.html',
  styleUrl: './non-modal-window.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NonModalWindowDemo {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly lastFocus = new WeakMap<HTMLElement, HTMLElement>();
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
  protected readonly marks = Array.from({ length: 16 }, (_, index) => index * 160);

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
    const areas = [this.host, ...this.host.querySelectorAll<HTMLElement>('[role="dialog"]')];
    if (areas.length === 1) return;

    event.preventDefault();
    const current = areas.indexOf(this.areaOf(target));
    const next = areas[(current + step + areas.length) % areas.length];
    const fallback = next === this.host ? this.simple().nativeElement : next;
    (this.lastFocus.get(next) ?? fallback).focus();
  }

  protected open(kind: WindowKind): void {
    // WebKit can activate a launcher without focusing it first.
    this.lastFocus.set(this.host, this[kind]().nativeElement);
    const id = this.nextId++;
    const layer = ++this.topLayer;
    const offset = ((id - 1) % 5) * 48;
    // A save in another window must not overwrite an open form's draft.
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
