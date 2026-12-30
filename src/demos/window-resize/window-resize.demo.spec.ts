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

    const trigger = Array.from(root.querySelectorAll<HTMLButtonElement>('.launchers button')).find(
      (button) => button.textContent.trim() === title,
    )!;
    trigger.focus();
    trigger.click();
    await fixture.whenStable();

    const window = root.querySelector<HTMLElement>(
      `:is(.controls, .window-layer) app-resize-window[kind="${kind}"]`,
    )!;
    const target = window.querySelector('button[aria-label="Закрыть"]')!;
    expect(document.activeElement).toBe(target);
    const handles = Array.from(window.querySelectorAll<HTMLButtonElement>('.handle'));
    expect(handles.length).toBeGreaterThan(0);
    expect(handles.every((handle) => handle.tabIndex === -1)).toBe(true);
    expect(
      window
        .querySelector('.surface')
        ?.lastElementChild?.matches('.window-transform[tabindex="0"]'),
    ).toBe(true);

    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(document.activeElement).toBe(trigger);
  });

  it('only renders popover settings while the gear is expanded', async () => {
    const fixture = TestBed.createComponent(WindowResizeDemo);
    const root: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();

    Array.from(root.querySelectorAll<HTMLButtonElement>('.launchers button'))
      .find((button) => button.textContent.trim() === 'Поповер')!
      .click();
    await fixture.whenStable();

    const popover = root.querySelector('app-resize-window[kind="popover"]')!;
    const gear = popover.querySelector<HTMLButtonElement>('button[aria-label="Размер"]')!;
    expect(gear.getAttribute('aria-expanded')).toBe('false');
    expect(popover.querySelector('input, kbq-select')).toBeNull();

    gear.click();
    await fixture.whenStable();
    expect(gear.getAttribute('aria-expanded')).toBe('true');
    expect(gear.classList.contains('kbq-active')).toBe(true);
    expect(document.activeElement).toBe(popover.querySelector('.size-editor input'));

    gear.click();
    await fixture.whenStable();
    expect(gear.getAttribute('aria-expanded')).toBe('false');
    expect(gear.classList.contains('kbq-active')).toBe(false);
    expect(popover.querySelector('input, kbq-select')).toBeNull();
    expect(document.activeElement).toBe(gear);
  });

  it('returns focus to the size button when an edge opened the editor', async () => {
    const fixture = TestBed.createComponent(WindowResizeDemo);
    const root: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();

    root.querySelector<HTMLButtonElement>('.launchers > button')!.click();
    await fixture.whenStable();

    const window = root.querySelector('app-resize-window.nonmodal-window')!;
    window.querySelector<HTMLButtonElement>('.handle--right')!.click();
    await fixture.whenStable();

    const cancel = Array.from(
      window.querySelectorAll<HTMLButtonElement>('.size-editor button'),
    ).find((button) => button.textContent.trim() === 'Отмена')!;
    cancel.click();
    await fixture.whenStable();

    expect(document.activeElement).toBe(window.querySelector('button[aria-label="Размер"]'));
  });
});
