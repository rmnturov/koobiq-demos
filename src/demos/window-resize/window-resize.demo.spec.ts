import { TestBed } from '@angular/core/testing';
import { WindowResizeDemo } from './window-resize.demo';

describe('window resize demo focus', () => {
  it.each([
    ['nonmodal', 'Немодальное окно', 'button[aria-label="Закрыть"]', true],
    ['popover', 'Поповер', '.surface', false],
  ])(
    'moves focus into the %s and restores it on close',
    async (kind, title, focusSelector, handlesInTabOrder) => {
      const fixture = TestBed.createComponent(WindowResizeDemo);
      const root: HTMLElement = fixture.nativeElement;
      await fixture.whenStable();

      const trigger = Array.from(root.querySelectorAll('button')).find(
        (button) => button.textContent.trim() === title,
      )!;
      trigger.focus();
      trigger.click();
      await fixture.whenStable();

      const window = root.querySelector<HTMLElement>(`app-resize-window[kind="${kind}"]`)!;
      const target = window.querySelector(focusSelector)!;
      expect(document.activeElement).toBe(target);
      const handles = Array.from(window.querySelectorAll<HTMLButtonElement>('.handle'));
      expect(handles.length).toBeGreaterThan(0);
      expect(handles.every((handle) => handle.tabIndex === (handlesInTabOrder ? 0 : -1))).toBe(
        true,
      );

      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(document.activeElement).toBe(trigger);
    },
  );
});
