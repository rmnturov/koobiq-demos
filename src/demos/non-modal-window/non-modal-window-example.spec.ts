import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { KbqOverflowShadowContainer, KbqOverflowShadowTop } from '@koobiq/components/core';
import { KbqScrollbar } from '@koobiq/components/scrollbar';
import { DemoWindow } from './demo-window';
import { WindowBounds } from './window-bounds';
import { NonModalWindowExample } from './non-modal-window-example';

describe('non-modal window documentation example', () => {
  function render() {
    const fixture = TestBed.createComponent(NonModalWindowExample);
    const root: HTMLElement = fixture.nativeElement;
    const dialogs = () => Array.from(root.querySelectorAll<HTMLElement>('[role="dialog"]'));
    const click = (button: HTMLButtonElement) => {
      button.click();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    const [withHeader, withoutHeader, form] =
      root.querySelectorAll<HTMLButtonElement>('.actions button');
    return { fixture, root, dialogs, click, withHeader, withoutHeader, form };
  }

  it('keeps the launchers and dialogs outside the scrolling article', () => {
    const { root, dialogs, withHeader } = render();
    const scroll = root.querySelector('kbq-scrollbar')!;
    expect(scroll.querySelector('article kbq-markdown')).toBeTruthy();
    expect(root.querySelector<HTMLElement>('.windows')!.style.position).toBe('absolute');
    expect(scroll.contains(withHeader)).toBe(false);
    expect(scroll.contains(dialogs()[0])).toBe(false);
  });

  it('links the button row shadow to the auto-hiding article scrollbar', () => {
    const { fixture } = render();
    const header = fixture.debugElement.query(By.directive(KbqOverflowShadowTop));
    const scroll = fixture.debugElement.query(By.directive(KbqScrollbar));
    expect(scroll.injector.get(KbqScrollbar).mode()).toBe('hover');
    expect(header.injector.get(KbqOverflowShadowTop).ref()).toBe(
      scroll.injector.get(KbqOverflowShadowContainer),
    );
  });

  it('applies separate drag boundaries to the three open windows', () => {
    const { fixture, click, withoutHeader, form } = render();
    click(withoutHeader);
    click(form);
    const settings = fixture.debugElement.queryAll(By.directive(DemoWindow)).map((el) => {
      const dialog = el.injector.get(DemoWindow);
      const bounds = el.injector.get(WindowBounds);
      return [dialog.kind(), bounds.scope(), bounds.insets(), dialog.allowOutside()];
    });
    expect(settings).toEqual([
      ['simple', 'parent', {}, false],
      ['grip', 'parent', {}, true],
      ['form', 'parent', { top: 16, right: 16, bottom: 16, left: 16 }, false],
    ]);
  });

  it('returns to the same draft above the other windows and saves only on request', () => {
    const { dialogs, click, form, withoutHeader } = render();
    click(form);
    const dialog = dialogs()[1];
    const input = dialog.querySelector('input')!;
    expect(document.activeElement).toBe(input);
    input.value = 'Черновик';
    click(withoutHeader);
    const other = dialogs()[2];
    click(form);
    expect(dialogs()).toHaveLength(3);
    expect(Number(dialog.style.zIndex)).toBeGreaterThan(Number(other.style.zIndex));
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('Черновик');

    click(dialog.querySelector<HTMLButtonElement>('footer button')!);
    click(form);
    const reopened = dialogs()[2];
    expect(reopened.querySelector('input')!.value).toBe('Черновик');
    reopened.querySelector('input')!.value = 'Правка';
    click(reopened.querySelector<HTMLButtonElement>('footer button:last-child')!);
    click(form);
    expect(dialogs()[2].querySelector('input')!.value).toBe('Черновик');
  });

  it('leaves article focus alone until a window is requested', () => {
    const before = document.activeElement;
    const { dialogs, click, withHeader } = render();
    expect(document.activeElement).toBe(before);
    expect(dialogs()).toHaveLength(1);
    const [first] = dialogs();
    expect(first.querySelector('header.cdk-drag-handle')).toBeTruthy();
    click(withHeader);
    expect(document.activeElement).toBe(first);
    expect(dialogs()).toEqual([first]);
    click(first.querySelector<HTMLButtonElement>('.close')!);
    expect(document.activeElement).toBe(withHeader);
    click(withHeader);
    expect(document.activeElement).toBe(dialogs()[0]);
  });

  it('keeps one of each variant and raises the requested window without recreating it', () => {
    const { dialogs, click, withHeader, withoutHeader } = render();
    click(withoutHeader);
    const [first, second] = dialogs();
    expect(second.querySelector('header')).toBeNull();
    expect(second.querySelector('.horizontal-grip.cdk-drag-handle')).toBeTruthy();
    expect(document.activeElement).toBe(second);
    click(withHeader);
    expect(Number(first.style.zIndex)).toBeGreaterThan(Number(second.style.zIndex));
    click(withoutHeader);
    expect(dialogs()).toEqual([first, second]);
    expect(Number(second.style.zIndex)).toBeGreaterThan(Number(first.style.zIndex));
    expect(document.activeElement).toBe(second);
  });
});
