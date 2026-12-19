import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { INCIDENT_ROWS, OPERATORS } from './grid-cell-edit.data';
import { GridCellEditDemo } from './grid-cell-edit.demo';

describe('Incident grid keyboard editing', () => {
  beforeEach(() => {
    // AG Grid uses offsetParent to position the popup and skip invisible options.
    // jsdom has no layout, so even visible options would have a null offsetParent.
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.isConnected ? this.parentElement : null;
    });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function focusCell(column: 'title' | 'assignee') {
    const fixture = TestBed.createComponent(GridCellEditDemo);
    fixture.detectChanges();
    await fixture.whenStable();
    const grid = fixture.nativeElement.querySelector(
      '.grid-cell-edit-demo__grid--incident-focus',
    ) as HTMLElement;
    const cell = grid.querySelector<HTMLElement>(`[row-index="0"] [col-id="${column}"]`)!;
    await vi.waitFor(() => expect(cell.querySelector('demo-grid-cell-renderer')).toBeTruthy());
    cell.focus();
    return cell;
  }

  function press(key: string, shiftKey = false) {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        shiftKey,
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  it('visits the incident link between the title cell and settings', async () => {
    const cell = await focusCell('title');
    const link = cell.querySelector('a')!;
    expect(link.href).toBe(INCIDENT_ROWS[0].referenceUrl);
    press('Tab');
    expect(document.activeElement).toBe(link);
    press('Enter');
    expect(document.activeElement).toBe(link);
    expect(cell.querySelector('input')).toBeNull();
    press('Delete');
    press('Backspace');
    expect(link.textContent?.trim()).toBe(INCIDENT_ROWS[0].title);
    press('Tab', true);
    expect(document.activeElement).toBe(cell);
    press('Tab');
    press('Tab');
    expect(document.activeElement?.matches('.kbq-settings-menu-trigger')).toBe(true);
    press('Tab', true);
    expect(document.activeElement).toBe(link);
  });

  it('keeps the source link visible and named after clearing the title', async () => {
    const cell = await focusCell('title');
    press('F2');
    const editor = cell.querySelector('input')!;
    editor.value = '   ';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    press('Tab');
    expect(document.activeElement).toBe(cell);
    await vi.waitFor(() =>
      expect(cell.querySelector('a')?.textContent?.trim()).toBe('Источник инцидента'),
    );
    press('Tab');
    expect(document.activeElement).toBe(cell.querySelector('a'));
  });

  it.each([
    ['Enter', false, OPERATORS[1]],
    ['Tab', false, OPERATORS[1]],
    ['Tab', true, OPERATORS[1]],
    ['Escape', false, OPERATORS[0]],
  ] as const)('handles %s (shift: %s) in the open operator list', async (key, shift, expected) => {
    const cell = await focusCell('assignee');
    press('Enter');
    await vi.waitFor(() => expect(cell.querySelector('[aria-expanded="true"]')).toBeTruthy());
    press('ArrowDown');
    expect(
      document.querySelector('[role="option"][aria-selected="true"]')?.textContent?.trim(),
    ).toBe(OPERATORS[1]);
    press(key, shift);
    expect(document.activeElement).toBe(cell);
    await vi.waitFor(() => expect(cell.textContent?.trim()).toBe(expected));
  });
});
