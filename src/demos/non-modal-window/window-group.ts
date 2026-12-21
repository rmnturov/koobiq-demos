import { Directive, ElementRef, inject, signal, viewChild, viewChildren } from '@angular/core';
import { DemoWindow, WindowKind } from './demo-window';

export interface OpenWindow {
  id: number;
  kind: WindowKind;
  layer: number;
  offset: number;
  initialNote?: string;
  launcher?: HTMLElement;
}

// Each group owns its windows, stacking order and keyboard navigation.
@Directive({
  host: {
    '(focusin)': 'rememberFocus($event)',
    '(document:keydown.f6)': 'switchArea($event, 1)',
    '(document:keydown.shift.f6)': 'switchArea($event, -1)',
  },
})
export abstract class WindowGroup {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly lastFocus = new WeakMap<HTMLElement, HTMLElement>();
  private readonly dialogs = viewChildren(DemoWindow);
  private readonly firstLauncher = viewChild.required('firstLauncher', {
    read: ElementRef<HTMLButtonElement>,
  });
  private nextId = 1;
  private topLayer = 0;
  protected readonly windows = signal<OpenWindow[]>([]);

  private areaOf(target: HTMLElement): HTMLElement {
    const dialog = target.closest<HTMLElement>('[role="dialog"]');
    return dialog && this.host.contains(dialog) ? dialog : this.host;
  }

  protected rememberFocus(event: FocusEvent): void {
    if (event.target instanceof HTMLElement) {
      this.lastFocus.set(this.areaOf(event.target), event.target);
    }
  }

  protected switchArea(event: Event, step: 1 | -1): void {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof HTMLElement)) return;
    if (this.host.closest('[inert]')) return;
    if (!this.host.contains(target) && target !== this.host.ownerDocument.body) return;

    // DOM order stays stable as focus changes the stacking order.
    const areas = [this.host, ...this.dialogs().map((window) => window.dialog().nativeElement)];
    if (areas.length === 1) return;

    event.preventDefault();
    const current = areas.indexOf(this.areaOf(target));
    const next = areas[(current + step + areas.length) % areas.length];
    this.focusArea(next);
  }

  private focusArea(area: HTMLElement): void {
    const fallback = area === this.host ? this.firstLauncher().nativeElement : area;
    (this.lastFocus.get(area) ?? fallback).focus();
  }

  protected open(kind: WindowKind, trigger?: Event | HTMLElement, initialNote?: string): void {
    // WebKit can activate a launcher without focusing it first.
    const target = trigger instanceof Event ? trigger.currentTarget : trigger;
    const launcher = target instanceof HTMLElement ? target : undefined;
    if (launcher) this.lastFocus.set(this.host, launcher);
    if (kind === 'form' || kind === 'padding' || kind === 'incident') {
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
    this.windows.update((items) => [...items, { id, kind, layer, offset, initialNote, launcher }]);
  }

  protected activate(id: number): void {
    if (this.windows().some((item) => item.id === id && item.layer === this.topLayer)) return;
    const layer = ++this.topLayer;
    this.windows.update((items) =>
      items.map((item) => (item.id === id ? { ...item, layer } : item)),
    );
  }

  protected close({ id, launcher }: OpenWindow, event: Event): void {
    // Keyboard activation needs a visible focus target. Pointer clicks should keep the page in place.
    (launcher ?? this.firstLauncher().nativeElement).focus({
      preventScroll: event instanceof MouseEvent && event.detail > 0,
    });
    this.windows.update((items) => items.filter((item) => item.id !== id));
  }
}
