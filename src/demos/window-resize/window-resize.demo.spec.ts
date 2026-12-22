import { TestBed } from '@angular/core/testing';
import { WindowResizeDemo } from './window-resize.demo';

describe('window resize demo focus', () => {
  it.each([
    ['nonmodal', 'Немодальное окно'],
    ['popover', 'Поповер'],
  ])('moves focus into the %s and restores it on close', async (kind, title) => {
    const fixture = TestBed.createComponent(WindowResizeDemo);
    const root: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();

    const trigger = Array.from(root.querySelectorAll('button')).find(
      (button) => button.textContent.trim() === title,
    )!;
    trigger.focus();
    trigger.click();
    await fixture.whenStable();

    const close = root.querySelector<HTMLButtonElement>(
      `app-resize-window[kind="${kind}"] button[aria-label="Закрыть"]`,
    )!;
    expect(document.activeElement).toBe(close);

    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(document.activeElement).toBe(trigger);
  });
});
