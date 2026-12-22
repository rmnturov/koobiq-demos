import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { KBQ_ANIMATIONS_CONFIG } from '@koobiq/components/core';
import { DemoWindow } from './demo-window';
import { NonModalWindowDemo } from './non-modal-window.demo';

describe('non-modal windows', () => {
  function render() {
    const fixture = TestBed.createComponent(NonModalWindowDemo);
    const root: HTMLElement = fixture.nativeElement;
    const sync = () => fixture.detectChanges();
    const dialogs = () =>
      Array.from(root.querySelectorAll<HTMLElement>('.controls [role="dialog"]'));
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
    expect(root.querySelector('input, output')).toBeNull();
    const opener = root.querySelector('button')!;
    opener.focus();
    expect(document.activeElement).toBe(opener);
    escape(opener);
    expect(dialogs()).toEqual([dialog]);
    click('Длинный текст');
    expect(dialogs()).toHaveLength(2);
    expect(dialogs()[0]).toBe(dialog);
  });

  it('starts in the viewport without insets and can switch the same windows to a parent', () => {
    const { root, dialogs, click, sync } = render();
    const [dialog] = dialogs();
    const bounds = root.querySelector<HTMLElement>('.windows')!;
    expect(bounds.style.position).toBe('fixed');
    expect(bounds.style.inset).toMatch(/^0px( 0px)*$/);
    click('Границы');
    const [parent, overflow] = root.querySelectorAll<HTMLInputElement>(
      '.settings kbq-toggle input',
    );
    expect(parent.checked).toBe(false);
    expect(overflow.checked).toBe(false);
    expect(root.querySelectorAll('.settings .insets input')).toHaveLength(4);
    parent.click();
    sync();
    expect(bounds.style.position).toBe('absolute');
    expect(dialogs()).toEqual([dialog]);
    click('Границы');
    expect(bounds.style.position).toBe('absolute');
  });

  it('opens the linked incident and keeps unrelated URL state when closing and reopening it', () => {
    const url = location.href;
    try {
      history.replaceState(history.state, '', '?other=1&incident=1042#details');
      const { dialogs, click, escape } = render();
      expect(dialogs()).toHaveLength(1);
      const [details] = dialogs();
      expect(details.querySelector('h2')!.textContent).toContain('1042');
      expect(document.activeElement).toBe(details);
      click('Детали инцидента');
      expect(dialogs()).toEqual([details]);
      escape(details);
      expect(location.search).toBe('?other=1');
      expect(location.hash).toBe('#details');
      expect(document.activeElement?.textContent?.trim()).toBe('Детали инцидента');
      click('Детали инцидента');
      expect(location.search).toBe('?other=1&incident=1042');
      expect(location.hash).toBe('#details');
    } finally {
      history.replaceState(history.state, '', url);
    }
  });

  it('raises the same form with its draft, focus and F6 order intact', () => {
    const { root, dialogs, click, escape } = render();
    const opener = root.querySelectorAll<HTMLButtonElement>('.examples button')[2];
    click('Форма с рукояткой');
    const [simple, form] = dialogs();
    const field = form.querySelector('input')!;
    field.value = 'Черновик';
    click('Длинный текст');
    const long = dialogs()[2];
    opener.focus();
    click('Форма с рукояткой');
    expect(dialogs()).toEqual([simple, form, long]);
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('Черновик');
    expect(Number(form.style.zIndex)).toBeGreaterThan(Number(long.style.zIndex));
    pressF6();
    expect(document.activeElement).toBe(long);
    pressF6();
    expect(document.activeElement).toBe(opener);

    const cancel = form.querySelector<HTMLButtonElement>('footer button:last-child')!;
    cancel.focus();
    opener.focus();
    click('Форма с рукояткой');
    expect(document.activeElement).toBe(cancel);
    escape(cancel);
    expect(document.activeElement).toBe(opener);
    click('Форма с рукояткой');
    expect(dialogs()).toHaveLength(3);
    const fresh = dialogs()[2];
    expect(fresh).not.toBe(form);
    expect(document.activeElement).toBe(fresh.querySelector('input'));
    expect(fresh.querySelector('input')!.value).toBe('');
  });

  it('reuses the delete confirmation independently of the open form', () => {
    const { dialogs, click, escape } = render();
    click('За верхний отступ');
    const [simple, confirmation] = dialogs();
    const cancel = confirmation.querySelector<HTMLButtonElement>('footer button:last-child')!;
    click('Форма с рукояткой');
    const form = dialogs()[2];
    click('За верхний отступ');
    expect(dialogs()).toEqual([simple, confirmation, form]);
    expect(document.activeElement).toBe(cancel);
    expect(Number(confirmation.style.zIndex)).toBeGreaterThan(Number(form.style.zIndex));
    escape(cancel);
    expect(dialogs()).toEqual([simple, form]);
  });

  it('ignores repeated form activation before the first render', () => {
    const { root, dialogs, sync } = render();
    const opener = root.querySelectorAll<HTMLButtonElement>('.examples button')[2];
    opener.click();
    opener.click();
    sync();
    expect(dialogs()).toHaveLength(2);
    expect(document.activeElement).toBe(dialogs()[1].querySelector('input'));
  });

  it('keeps the Markdown specification on the page outside the floating windows', () => {
    const { root, dialogs, escape } = render();
    const article = root.querySelector('article kbq-markdown');
    expect(article?.querySelector('h1')?.textContent).toContain('Немодальное окно');
    expect(article?.closest('.windows')).toBeNull();
    expect(article?.querySelector('table')?.textContent).toContain('Shift+F6');
    escape(dialogs()[0]);
    expect(root.querySelector('article kbq-markdown')).toBe(article);
  });

  it('embeds the example after the specification with independent focus and form labels', () => {
    const { root, click, dialogs, sync } = render();
    const example = root.querySelector<HTMLElement>(
      '.article-copy > kbq-markdown + non-modal-window-example',
    )!;
    const launcher = example.querySelector<HTMLButtonElement>('.actions button:last-child')!;
    click('Форма с рукояткой');
    const pageField = dialogs()[1].querySelector('input')!;
    launcher.click();
    sync();
    const exampleField = example.querySelector('input')!;
    expect(example.querySelector('label')!.control).toBe(exampleField);
    expect(exampleField.id).not.toBe(pageField.id);
    expect(document.activeElement).toBe(exampleField);
    pressF6();
    expect(document.activeElement).toBe(launcher);
    pressF6({ shiftKey: true });
    expect(document.activeElement).toBe(exampleField);
    pageField.focus();
    pressF6();
    expect(document.activeElement?.textContent?.trim()).toBe('Форма с рукояткой');
  });

  it('moves focus into the initial window and each newly opened text window', () => {
    const { dialogs, click } = render();
    expect(document.activeElement).toBe(dialogs()[0]);
    for (const name of ['Длинный текст', 'За рукоятку', 'Простое окно']) {
      click(name);
      expect(document.activeElement).toBe(dialogs().at(-1));
    }
  });

  it('shows the window focus ring only after keyboard navigation', () => {
    const { dialogs, sync } = render();
    const [dialog] = dialogs();
    expect(document.activeElement).toBe(dialog);
    expect(dialog.classList.contains('keyboard-input')).toBe(false);

    pressF6();
    pressF6({ shiftKey: true });
    sync();
    expect(document.activeElement).toBe(dialog);
    expect(dialog.classList.contains('keyboard-input')).toBe(true);

    dialog
      .querySelector('header')!
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, buttons: 1, detail: 1 }));
    sync();
    expect(document.activeElement).toBe(dialog);
    expect(dialog.classList.contains('keyboard-input')).toBe(false);
  });

  it('keeps windows in opening order between page controls even when another window is raised', () => {
    const { root, dialogs, click, sync } = render();
    click('Форма с рукояткой');
    click('За рукоятку');
    const [simple, form, grip] = dialogs();
    simple.querySelector('button')!.focus();
    sync();

    const controls = Array.from(
      root.querySelectorAll<HTMLElement>('.controls :is(button, input, [tabindex="0"])'),
    );
    const openers = Array.from(root.querySelectorAll('.examples button'));
    const windowControls = [simple, form, grip].flatMap((dialog) =>
      Array.from(dialog.querySelectorAll('button, input')),
    );
    expect(controls).toEqual([...openers.slice(0, 4), ...windowControls, ...openers.slice(4)]);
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

  async function openParentModal() {
    TestBed.configureTestingModule({
      providers: [{ provide: KBQ_ANIMATIONS_CONFIG, useValue: { animationsDisabled: true } }],
    });
    const { click, dialogs, root } = render();
    const [pageWindow] = dialogs();
    const app = TestBed.inject(ApplicationRef);
    const settle = async () => {
      app.tick();
      await app.whenStable();
    };
    click('Открыть модальное окно');
    await settle();
    const modal = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]')!;
    return { modal, root, pageWindow, dialogs, settle };
  }

  it('keeps focus and child windows inside the modal until their parent closes', async () => {
    const { modal, root, pageWindow, dialogs, settle } = await openParentModal();
    expect(modal).toBeTruthy();
    expect(root.closest('[inert]')).toBeTruthy();
    const launcher = modal.querySelector<HTMLButtonElement>('kbq-modal-footer button')!;
    launcher.click();
    await settle();
    const child = modal.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(document.activeElement).toBe(child);
    expect(pressF6()).toBe(true);
    expect(document.activeElement).toBe(launcher);
    pressF6({ shiftKey: true });
    expect(document.activeElement).toBe(child);
    child.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        keyCode: 27,
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();
    expect(child.isConnected).toBe(false);
    expect(document.activeElement).toBe(launcher);
    launcher.click();
    await settle();
    const nextChild = modal.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(nextChild.isConnected).toBe(true);
    modal.querySelector<HTMLButtonElement>('.kbq-modal-close')!.click();
    await settle();
    expect(modal.isConnected).toBe(false);
    expect(nextChild.isConnected).toBe(false);
    expect(root.closest('[inert]')).toBeNull();
    expect(document.activeElement?.textContent?.trim()).toBe('Открыть модальное окно');
    expect(dialogs()).toEqual([pageWindow]);
  });

  it('limits F6 and child cleanup to the topmost modal', async () => {
    const { modal: first, pageWindow, settle } = await openParentModal();
    const [openChild, openNested] =
      first.querySelectorAll<HTMLButtonElement>('kbq-modal-footer button');
    openChild.click();
    await settle();
    const firstChild = first.querySelector<HTMLElement>('section[role="dialog"]')!;
    openNested.click();
    await settle();
    const second = document.querySelectorAll<HTMLElement>('app-modal-example')[1];
    expect(first.closest('[inert]')).toBeTruthy();
    const actions = second.querySelectorAll<HTMLButtonElement>('kbq-modal-footer button');
    expect(actions).toHaveLength(1);
    const launcher = actions[0];
    expect(document.activeElement).toBe(launcher);
    launcher.click();
    await settle();
    const secondChild = second.querySelector<HTMLElement>('section[role="dialog"]')!;
    expect(secondChild.getAttribute('aria-labelledby')).not.toBe(
      firstChild.getAttribute('aria-labelledby'),
    );
    expect(document.activeElement).toBe(secondChild);
    pressF6();
    expect(document.activeElement).toBe(launcher);
    pressF6({ shiftKey: true });
    expect(document.activeElement).toBe(secondChild);
    pressF6();
    launcher.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        keyCode: 27,
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();
    expect(secondChild.isConnected).toBe(false);
    expect(second.isConnected).toBe(false);
    expect(first.closest('[inert]')).toBeNull();
    expect(document.activeElement).toBe(openNested);
    pressF6();
    expect(document.activeElement).toBe(firstChild);
    first.querySelector<HTMLButtonElement>('.kbq-modal-close')!.click();
    await settle();
    expect(firstChild.isConnected).toBe(false);
    expect(pageWindow.isConnected).toBe(true);
  });

  it('cycles by window in both directions and remembers focus within each area', () => {
    const { root, dialogs, click, sync } = render();
    click('Форма с рукояткой');
    click('За рукоятку');
    const [simple, form, grip] = dialogs();
    const pageButton = root.querySelectorAll<HTMLButtonElement>('.examples button')[1];
    const formField = form.querySelector('input')!;
    const close = grip.querySelector<HTMLButtonElement>('.close')!;
    formField.focus();
    formField.value = 'Пример';
    close.focus();
    pageButton.focus();
    expect(pressF6()).toBe(true);
    expect(document.activeElement).toBe(simple);
    pressF6();
    sync();
    expect(document.activeElement).toBe(formField);
    expect(Number(form.style.zIndex)).toBeGreaterThan(Number(simple.style.zIndex));
    pressF6();
    expect(document.activeElement).toBe(close);
    pressF6();
    expect(document.activeElement).toBe(pageButton);
    for (const target of [close, formField, simple, pageButton]) {
      expect(pressF6({ shiftKey: true })).toBe(true);
      expect(document.activeElement).toBe(target);
    }
    expect(formField.value).toBe('Пример');
  });

  it('focuses the window when the previous control is disabled or removed', () => {
    const { click, dialogs } = render();
    click('Форма с рукояткой');
    const [simple, form] = dialogs();
    const cancel = form.querySelector<HTMLButtonElement>('footer button:last-child')!;
    cancel.focus();
    pressF6({ shiftKey: true });
    expect(document.activeElement).toBe(simple);
    cancel.disabled = true;
    pressF6();
    expect(document.activeElement).toBe(form);

    const close = form.querySelector<HTMLButtonElement>('.close')!;
    close.focus();
    pressF6();
    close.remove();
    pressF6({ shiftKey: true });
    expect(document.activeElement).toBe(form);
  });

  it('uses the initial focus target on each return when focus memory is off', () => {
    const fixture = TestBed.createComponent(DemoWindow);
    for (const [name, value] of Object.entries({
      id: 1,
      kind: 'form',
      layer: 1,
      offset: 0,
      rememberLastFocus: false,
    })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const field = root.querySelector('input')!;
    expect(document.activeElement).toBe(field);
    field.value = 'Черновик';
    root.querySelector<HTMLButtonElement>('footer button')!.focus();
    fixture.componentInstance.focusOnReturn();
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('Черновик');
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

  it('uses only a close icon for short text and a footer close button for long text', () => {
    const { dialogs, click } = render();
    click('Длинный текст');
    const [simple, long] = dialogs();
    expect(simple.querySelector('footer')).toBeNull();
    expect(simple.querySelector('.close')).toBeTruthy();
    expect(long.querySelector('.close')).toBeNull();
    expect(long.querySelector('footer')?.textContent?.trim()).toBe('Закрыть');
    click('Закрыть');
    expect(dialogs()).toEqual([simple]);
  });

  it('shows a description list without a footer in the window with the horizontal grip', () => {
    const { dialogs, click } = render();
    click('За рукоятку');
    const grip = dialogs()[1];
    expect(grip.querySelectorAll('kbq-dl kbq-dt').length).toBeGreaterThan(1);
    expect(grip.querySelectorAll('kbq-dd')).toHaveLength(grip.querySelectorAll('kbq-dt').length);
    expect(grip.querySelector('footer')).toBeNull();
    expect(grip.querySelector('.close')).toBeTruthy();
  });

  it('focuses the input on open and keeps only saved text across forms', () => {
    const { dialogs, click } = render();
    const openForm = () => {
      click('Форма с рукояткой');
      const field = dialogs()[1].querySelector('input')!;
      expect(document.activeElement).toBe(field);
      return field;
    };
    openForm().value = 'Заметка';
    click('Сохранить');
    const field = openForm();
    expect(field.value).toBe('Заметка');
    field.value = 'Не сохранять';
    click('Отмена');
    expect(openForm().value).toBe('Заметка');
  });

  it('focuses Cancel on deletion and clears the saved note only on confirmation', () => {
    const { dialogs, click } = render();
    click('Форма с рукояткой');
    dialogs()[1].querySelector('input')!.value = 'Пример';
    click('Сохранить');
    click('За верхний отступ');
    const confirm = dialogs()[1];
    expect(confirm.querySelector('.close')).toBeNull();
    const actions = Array.from(confirm.querySelectorAll('footer button'));
    expect(actions.map((action) => action.textContent.trim())).toEqual(['Удалить', 'Отмена']);
    expect(document.activeElement).toBe(actions[1]);
    click('Отмена');
    click('Форма с рукояткой');
    expect(dialogs()[1].querySelector('input')!.value).toBe('Пример');
    click('Отмена');
    click('За верхний отступ');
    click('Удалить');
    click('Форма с рукояткой');
    expect(dialogs()[1].querySelector('input')!.value).toBe('');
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

  it('keeps multiple simple windows and raises them on focus and pointer down', () => {
    const { dialogs, click, sync } = render();
    click('Простое окно');
    expect(dialogs()).toHaveLength(2);
    const [first, second] = dialogs();
    const layer = (dialog: HTMLElement) => Number(dialog.style.zIndex);
    expect(layer(second)).toBeGreaterThan(layer(first));
    first.querySelector('button')!.focus();
    sync();
    expect(layer(first)).toBeGreaterThan(layer(second));
    second.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    sync();
    expect(layer(second)).toBeGreaterThan(layer(first));
  });

  it('returns focus to the opener after closing the form', () => {
    const { dialogs, click, sync } = render();
    click('Форма с рукояткой');
    const form = dialogs()[1];
    form.querySelector('input')!.focus();
    form.querySelector<HTMLButtonElement>('footer button')!.click();
    sync();
    expect(dialogs()).toHaveLength(1);
    expect(document.activeElement?.textContent?.trim()).toBe('Форма с рукояткой');
  });

  it('shadows only the edges hiding text in each long window', () => {
    const { dialogs, click, sync } = render();
    click('Длинный текст');
    click('Длинный текст');
    const [, first, second] = dialogs();
    const region = first.querySelector<HTMLElement>('[role="region"]')!;
    const header = first.querySelector('header')!;
    const footer = first.querySelector('footer')!;
    Object.defineProperties(region, {
      clientHeight: { value: 300 },
      scrollHeight: { value: 800 },
    });
    const scrollTo = (top: number) => {
      region.scrollTop = top;
      region.dispatchEvent(new Event('scroll'));
      sync();
    };
    expect(region.matches('kbq-scrollbar.kbq-scrollbar-viewport')).toBe(true);
    scrollTo(0);
    expect(header.style.boxShadow).toBe('');
    expect(footer.style.boxShadow).toBe('var(--kbq-shadow-overflow-normal-top)');
    scrollTo(42);
    expect(header.style.boxShadow).toBe('var(--kbq-shadow-overflow-normal-bottom)');
    expect(footer.style.boxShadow).toBe('var(--kbq-shadow-overflow-normal-top)');
    expect(second.querySelector('header')!.style.boxShadow).toBe('');
    scrollTo(500);
    expect(header.style.boxShadow).toBe('var(--kbq-shadow-overflow-normal-bottom)');
    expect(footer.style.boxShadow).toBe('');
    scrollTo(0);
    expect(header.style.boxShadow).toBe('');
    expect(footer.style.boxShadow).toBe('var(--kbq-shadow-overflow-normal-top)');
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
