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
    'data-window-group': '',
    '(focusin)': 'rememberFocus($event)',
    '(document:keydown.f6)': 'switchArea($event, 1)',
    '(document:keydown.shift.f6)': 'switchArea($event, -1)',
  },
})
export abstract class WindowGroup {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private lastHostFocus?: HTMLElement;
  private readonly dialogs = viewChildren(DemoWindow);
  private readonly firstLauncher = viewChild.required('firstLauncher', {
    read: ElementRef<HTMLButtonElement>,
  });
  private nextId = 1;
  private topLayer = 0;
  protected readonly allowMultiple: readonly WindowKind[] = [];
  protected readonly windows = signal<OpenWindow[]>([]);

  private areaOf(target: HTMLElement): DemoWindow | this {
    const dialog = target.closest('[role="dialog"]');
    return this.dialogs().find((window) => window.dialog().nativeElement === dialog) ?? this;
  }

  // The documentation example has its own focus history and F6 cycle.
  private ownsFocus(target: HTMLElement): boolean {
    if (target === this.host.ownerDocument.body) {
      return !this.host.parentElement?.closest('[data-window-group]');
    }
    return target.closest('[data-window-group]') === this.host;
  }

  protected rememberFocus(event: FocusEvent): void {
    if (
      event.target instanceof HTMLElement &&
      this.ownsFocus(event.target) &&
      this.areaOf(event.target) === this
    ) {
      this.lastHostFocus = event.target;
    }
  }

  protected switchArea(event: Event, step: 1 | -1): void {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof HTMLElement)) return;
    if (this.host.closest('[inert]')) return;
    if (!this.ownsFocus(target)) return;

    // DOM order stays stable as focus changes the stacking order.
    const areas = [this, ...this.dialogs()];
    if (areas.length === 1) return;

    event.preventDefault();
    const current = areas.indexOf(this.areaOf(target));
    const next = areas[(current + step + areas.length) % areas.length];
    next.focusOnReturn();
  }

  focusOnReturn(): void {
    const target = this.lastHostFocus;
    if (target && this.host.contains(target) && this.areaOf(target) === this) {
      target.focus();
      if (target.ownerDocument.activeElement === target) return;
    }
    this.firstLauncher().nativeElement.focus();
  }

  protected open(kind: WindowKind, trigger?: Event | HTMLElement, initialNote?: string): void {
    // WebKit can activate a launcher without focusing it first.
    const target = trigger instanceof Event ? trigger.currentTarget : trigger;
    const launcher = target instanceof HTMLElement ? target : undefined;
    if (launcher) this.lastHostFocus = launcher;
    if (!this.allowMultiple.includes(kind)) {
      const existing = this.windows().find((item) => item.kind === kind);
      if (existing) {
        this.activate(existing.id);
        // A second activation can arrive before the first render moves focus inside.
        const dialog = this.dialogs().find((window) => window.id() === existing.id);
        dialog?.focusOnReturn();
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
