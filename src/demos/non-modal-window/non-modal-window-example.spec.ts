import { TestBed } from '@angular/core/testing';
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
    const [withHeader, withoutHeader] = root.querySelectorAll<HTMLButtonElement>('.actions button');
    return { dialogs, click, withHeader, withoutHeader };
  }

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
