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

  it('keeps windows in opening order between page controls even when another window is raised', () => {
    const { root, dialogs, click, sync } = render();
    click('Форма с рукояткой');
    click('За рукоятку');
    const [simple, form, grip] = dialogs();
    simple.querySelector('button')!.focus();
    sync();

    const controls = Array.from(
      root.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]'),
    );
    const lastOpener = controls.findIndex(
      (control) => control.textContent?.trim() === 'За верхний отступ',
    );
    const pageField = root.querySelector('[aria-label="Поле на странице"]')!;
    const windowControls = [simple, form, grip].flatMap((dialog) =>
      Array.from(dialog.querySelectorAll('button, input')),
    );
    expect(controls[lastOpener + 1]).toBe(windowControls[0]);
    expect(controls.slice(lastOpener + 1, -2)).toEqual(windowControls);
    expect(controls.at(-2)).toBe(pageField);
    expect(controls.at(-1)?.textContent?.trim()).toBe('Счётчик +1');
  });

  function pressF6(options: KeyboardEventInit = {}) {
    const event = new KeyboardEvent('keydown', {
      key: 'F6',
      bubbles: true,
      cancelable: true,
      ...options,
    });
    document.activeElement!.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('cycles by window in both directions and remembers focus within each area', () => {
    const { root, dialogs, click, sync } = render();
    click('Форма с рукояткой');
    click('За рукоятку');
    const [simple, form, grip] = dialogs();
    const pageField = root.querySelector<HTMLInputElement>('[aria-label="Поле на странице"]')!;
    const formField = form.querySelector('input')!;
    const done = grip.querySelector<HTMLButtonElement>('footer button')!;
    formField.focus();
    formField.value = 'Пример';
    done.focus();
    pageField.focus();
    expect(pressF6()).toBe(true);
    expect(document.activeElement).toBe(simple);
    pressF6();
    sync();
    expect(document.activeElement).toBe(formField);
    expect(Number(form.style.zIndex)).toBeGreaterThan(Number(simple.style.zIndex));
    pressF6();
    expect(document.activeElement).toBe(done);
    pressF6();
    expect(document.activeElement).toBe(pageField);
    for (const target of [done, formField, simple, pageField]) {
      expect(pressF6({ shiftKey: true })).toBe(true);
      expect(document.activeElement).toBe(target);
    }
    expect(formField.value).toBe('Пример');
  });

  it('skips closed windows and leaves other shortcuts and empty-page F6 to the browser', () => {
    const { dialogs, click, escape } = render();
    click('Длинный текст');
    const [simple, long] = dialogs();
    escape(long);
    for (const modifier of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      expect(pressF6(modifier)).toBe(false);
    }
    expect(pressF6({ shiftKey: true })).toBe(true);
    expect(document.activeElement).toBe(simple);
    escape(simple);
    expect(pressF6()).toBe(false);
    expect(pressF6({ shiftKey: true })).toBe(false);
  });

  it('uses the full header by default and only the grip on the form', () => {
    const { dialogs, click } = render();
    click('Длинный текст');
    click('Форма с рукояткой');
    const [simple, long, form] = dialogs();
    for (const dialog of [simple, long]) {
      expect(dialog.querySelector('.cdk-drag-handle')).toBe(dialog.querySelector('header'));
      expect(dialog.querySelector('header i')).toBeNull();
    }
    const grip = form.querySelector('.cdk-drag-handle')!;
    expect(form.querySelectorAll('.cdk-drag-handle')).toHaveLength(1);
    expect(form.querySelector('header')!.contains(grip)).toBe(true);
    expect(grip.contains(form.querySelector('h2'))).toBe(false);
  });

  it('offers two named headerless windows with different drag targets', () => {
    const { dialogs, click, escape } = render();
    click('За рукоятку');
    click('За верхний отступ');
    const [, grip, padding] = dialogs();
    for (const dialog of [grip, padding]) {
      expect(dialog.querySelector('header, h2')).toBeNull();
      expect(dialog.getAttribute('aria-label')).toBeTruthy();
      expect(dialog.hasAttribute('aria-labelledby')).toBe(false);
      expect(dialog.querySelectorAll('.cdk-drag-handle')).toHaveLength(1);
    }
    expect(grip.querySelector('.horizontal-grip.cdk-drag-handle')).toBeTruthy();
    expect(padding.querySelector('.top-padding.cdk-drag-handle')).toBeTruthy();
    escape(padding);
    expect(document.activeElement?.textContent?.trim()).toBe('За верхний отступ');
    expect(dialogs()).toContain(grip);
  });

  it('raises windows on focus and pointer down without losing form values', () => {
    const { dialogs, click, sync } = render();
    click('Форма с рукояткой');
    click('Форма с рукояткой');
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
    click('Форма с рукояткой');
    const text = dialogs()[1].querySelector('input')!;
    text.value = 'Пример';
    text.dispatchEvent(new Event('input'));
    const field = root.querySelector<HTMLInputElement>('[aria-label="Поле на странице"]')!;
    expect(field.value).toBe('');
    click('Применить');
    expect(field.value).toBe('Пример');
    expect(dialogs()).toHaveLength(1);
    expect(document.activeElement?.textContent?.trim()).toBe('Форма с рукояткой');
  });

  it('exposes the long text as a named keyboard scroll region', () => {
    const { dialogs, click, escape } = render();
    click('Длинный текст');
    const region = dialogs()[1].querySelector<HTMLElement>('[role="region"]')!;
    expect(region.tabIndex).toBe(0);
    expect(region.getAttribute('aria-label')).toBeTruthy();
    region.focus();
    escape(region);
    expect(dialogs()).toHaveLength(1);
    expect(document.activeElement?.textContent?.trim()).toBe('Длинный текст');
  });

  it('closes only the requested window and allows reopening after the last closes', () => {
    const { dialogs, click, escape, sync } = render();
    click('Длинный текст');
    const [first, second] = dialogs();
    first.querySelector<HTMLButtonElement>('[aria-label="Закрыть"]')!.click();
    sync();
    expect(dialogs()).toEqual([second]);
    second.focus();
    escape(second);
    expect(dialogs()).toHaveLength(0);
    click('Простое окно');
    expect(dialogs()).toHaveLength(1);
  });
});
