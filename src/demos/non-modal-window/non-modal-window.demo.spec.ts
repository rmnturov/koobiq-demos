import { TestBed } from '@angular/core/testing';
import { NonModalWindowDemo } from './non-modal-window.demo';

describe('non-modal windows', () => {
  function render() {
    const fixture = TestBed.createComponent(NonModalWindowDemo);
    const root: HTMLElement = fixture.nativeElement;
    const sync = () => fixture.detectChanges();
    const dialogs = () => Array.from(root.querySelectorAll<HTMLElement>('[role="dialog"]'));
    const click = (name: string) => {
      Array.from(root.querySelectorAll('button'))
        .find((b) => b.textContent.trim() === name)!
        .click();
      sync();
    };
    const escape = (target: HTMLElement) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      sync();
    };
    sync();
    return { root, dialogs, click, escape, sync };
  }

  it('starts with one named dialog and leaves the page interactive', () => {
    const { root, dialogs, click, escape } = render();
    expect(dialogs()).toHaveLength(1);
    const [dialog] = dialogs();
    expect(dialog.getAttribute('aria-modal')).not.toBe('true');
    expect(
      document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent?.trim(),
    ).toBeTruthy();
    click('Счётчик +1');
    expect(root.querySelector('output')!.textContent.trim()).toBe('1');
    const input = root.querySelector('input')!;
    input.focus();
    expect(document.activeElement).toBe(input);
    escape(input);
    expect(dialogs()).toEqual([dialog]);
  });

  it('raises windows on focus and pointer down without losing form values', () => {
    const { dialogs, click, sync } = render();
    click('Открыть форму');
    click('Открыть форму');
    expect(dialogs()).toHaveLength(3);
    const [, first, second] = dialogs();
    const layer = (dialog: HTMLElement) => Number(dialog.style.zIndex);
    expect(layer(second)).toBeGreaterThan(layer(first));
    first.querySelector('input')!.value = 'Один';
    second.querySelector('input')!.value = 'Два';
    first.querySelector('input')!.focus();
    sync();
    expect(layer(first)).toBeGreaterThan(layer(second));
    second.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    sync();
    expect(layer(second)).toBeGreaterThan(layer(first));
    expect(
      dialogs()
        .slice(1)
        .map((d) => d.querySelector('input')!.value),
    ).toEqual(['Один', 'Два']);
  });

  it('applies text only from the submitted form and restores focus to its opener', () => {
    const { root, dialogs, click } = render();
    click('Открыть форму');
    const text = dialogs()[1].querySelector('input')!;
    text.value = 'Пример';
    text.dispatchEvent(new Event('input'));
    const field = root.querySelector('input')!;
    expect(field.value).toBe('');
    click('Применить');
    expect(field.value).toBe('Пример');
    expect(dialogs()).toHaveLength(1);
    expect(document.activeElement?.textContent?.trim()).toBe('Открыть форму');
  });

  it('exposes the long text as a named keyboard scroll region', () => {
    const { dialogs, click, escape } = render();
    click('Открыть длинный текст');
    const region = dialogs()[1].querySelector<HTMLElement>('[role="region"]')!;
    expect(region.tabIndex).toBe(0);
    expect(region.getAttribute('aria-label')).toBeTruthy();
    region.focus();
    escape(region);
    expect(dialogs()).toHaveLength(1);
    expect(document.activeElement?.textContent?.trim()).toBe('Открыть длинный текст');
  });

  it('closes only the requested window and allows reopening after the last closes', () => {
    const { dialogs, click, escape, sync } = render();
    click('Открыть длинный текст');
    const [first, second] = dialogs();
    first.querySelector<HTMLButtonElement>('[aria-label="Закрыть"]')!.click();
    sync();
    expect(dialogs()).toEqual([second]);
    second.focus();
    escape(second);
    expect(dialogs()).toHaveLength(0);
    click('Открыть простое окно');
    expect(dialogs()).toHaveLength(1);
  });
});
