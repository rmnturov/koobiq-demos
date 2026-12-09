import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { installFocusLayout } from '../drilldown-menu/testing/focus-layout';
import { GridTabExit } from './grid-tab-exit';

@Component({
  imports: [GridTabExit],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <button id="filters">Фильтры</button>
    <div id="notice">
      <button>Новые записи</button>
      <button id="notice-close">Скрыть уведомление</button>
    </div>
    <ag-grid-angular demoGridTabExit>
      <div id="header" role="columnheader" tabindex="0">ID</div>
      <div id="cell" role="gridcell" tabindex="0">INC-1</div>
      <button id="inside">Открыть запись</button>
    </ag-grid-angular>
    <button disabled>Недоступно</button>
    <button hidden>Скрыто</button>
    <div inert><button>Неактивная область</button></div>
    <button id="after-grid">Массовое действие</button>
  `,
})
class GridTabHost {}

describe('grid Tab exit', () => {
  installFocusLayout();
  afterEach(() => TestBed.resetTestingModule());

  function setup() {
    const fixture = TestBed.createComponent(GridTabHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const press = (id: string, init: KeyboardEventInit = {}) => {
      const element = root.querySelector<HTMLElement>(`#${id}`)!;
      element.focus();
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
        ...init,
      });
      element.dispatchEvent(event);
      return event;
    };
    return { root, press };
  }

  it.each(['header', 'cell', 'inside'])('leaves the grid with Tab from %s', (id) => {
    const { root, press } = setup();
    expect(press(id).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(root.querySelector('#after-grid'));
  });

  it('returns to the notice with Shift+Tab from a cell', () => {
    const { root, press } = setup();
    expect(press('cell', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(root.querySelector('#notice-close'));
  });

  it('skips a hidden notice when leaving backwards', () => {
    const { root, press } = setup();
    root.querySelector<HTMLElement>('#notice')!.hidden = true;
    press('header', { shiftKey: true });
    expect(document.activeElement).toBe(root.querySelector('#filters'));
  });

  it.each([{ key: 'ArrowDown' }, { ctrlKey: true }, { metaKey: true }, { altKey: true }])(
    'preserves grid navigation and browser shortcuts: %j',
    (init) => {
      const { root, press } = setup();
      expect(press('cell', init).defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(root.querySelector('#cell'));
    },
  );
});
