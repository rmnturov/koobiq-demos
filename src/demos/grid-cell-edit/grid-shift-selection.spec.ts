import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AgGridAngular } from 'ag-grid-angular';
import { EMPTY } from 'rxjs';
import { vi } from 'vitest';
import { ROW_SELECTION } from './grid-selection';
import {
  GridSelectionKey,
  GridSelectionRow,
  GridShiftSelection,
  GridShiftSelectionDirective,
} from './grid-shift-selection';

describe('Select all from a grid header', () => {
  it.each(['ctrlKey', 'metaKey'])('handles %s + A on a Russian keyboard layout', (modifier) => {
    const host = document.createElement('ag-grid-angular');
    const header = document.createElement('div');
    header.setAttribute('role', 'columnheader');
    host.append(header);
    const api = { selectAll: vi.fn(), getGridOption: () => ROW_SELECTION };
    TestBed.configureTestingModule({
      providers: [
        { provide: ElementRef, useValue: new ElementRef(host) },
        { provide: AgGridAngular, useValue: { api, modelUpdated: EMPTY, selectionChanged: EMPTY } },
      ],
    });
    TestBed.runInInjectionContext(() => new GridShiftSelectionDirective());
    const event = new KeyboardEvent('keydown', {
      key: 'ф',
      code: 'KeyA',
      [modifier]: true,
      bubbles: true,
      cancelable: true,
    });
    header.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(api.selectAll).toHaveBeenCalledTimes(1);
    expect(api.selectAll).toHaveBeenCalledWith('all', 'keyboardSelectAll');
  });
});

function fixture(values: boolean[]) {
  const selection = new GridShiftSelection();
  const rows: GridSelectionRow[] = values.map((selected, index) => ({
    id: String(index),
    selected,
  }));
  function move(index: number, key: GridSelectionKey, pageSize = 2) {
    const result = selection.move(rows, index, key, pageSize);
    if (!result) return index;
    for (const row of rows) {
      const value = result.updates.get(row.id);
      if (value !== undefined) row.selected = value;
    }
    return result.rowIndex;
  }
  return { selection, rows, move, states: () => rows.map((row) => row.selected) };
}

describe('GridShiftSelection', () => {
  it.each([false, true])('sets the anchor and destination to the inverse of %s', (initial) => {
    const { move, states } = fixture([!initial, initial, initial, initial]);
    expect(move(1, 'ArrowDown')).toBe(2);
    expect(states()).toEqual([!initial, !initial, !initial, initial]);
  });

  it('restores original values on reversal and across the anchor', () => {
    const { move, states } = fixture([true, false, false, true, false]);
    let index = move(2, 'End');
    expect(states()).toEqual([true, false, true, true, true]);
    index = move(index, 'ArrowUp');
    expect(states()).toEqual([true, false, true, true, false]);
    index = move(index, 'Home');
    expect(index).toBe(0);
    expect(states()).toEqual([true, true, true, true, false]);
    index = move(index, 'ArrowDown');
    index = move(index, 'ArrowDown');
    expect(index).toBe(2);
    expect(states()).toEqual([true, false, true, true, false]);
  });

  it('starts a new gesture after Shift is released', () => {
    const { selection, move, states } = fixture([false, false, false, false]);
    expect(move(0, 'ArrowDown')).toBe(1);
    selection.reset();
    expect(move(1, 'ArrowDown')).toBe(2);
    expect(states()).toEqual([true, false, false, false]);
  });

  it('restores mixed checkboxes when shrinking a deselection', () => {
    const { move, states } = fixture([true, true, false, true, false, true]);
    expect(move(1, 'End')).toBe(5);
    expect(states()).toEqual([true, false, false, false, false, false]);
    expect(move(5, 'PageUp', 3)).toBe(2);
    expect(states()).toEqual([true, false, false, true, false, true]);
  });

  it('moves by pages and clamps at the ends', () => {
    const { move, states } = fixture([false, false, false, false, false]);
    expect(move(1, 'PageDown')).toBe(3);
    expect(move(3, 'PageDown')).toBe(4);
    expect(move(4, 'PageDown')).toBe(4);
    expect(move(4, 'PageUp')).toBe(2);
    expect(move(2, 'Home')).toBe(0);
    expect(move(0, 'ArrowUp')).toBe(0);
    expect(states()).toEqual([true, true, false, false, false]);
    expect(move(0, 'End')).toBe(4);
    expect(states()).toEqual([false, true, true, true, true]);
  });

  it('starts again if the anchor is filtered or deleted', () => {
    const { selection, rows, move, states } = fixture([false, false, false, false]);
    move(0, 'ArrowDown');
    rows.shift();
    selection.resetIfAnchorMissing((id) => rows.some((row) => row.id === id));
    expect(move(0, 'ArrowDown')).toBe(1);
    expect(states()).toEqual([false, false, false]);
  });

  it('uses displayed order after sorting while tracking the anchor by id', () => {
    const { selection, rows, move, states } = fixture([false, false, false, false]);
    move(1, 'ArrowDown');
    rows.reverse();
    selection.resetIfAnchorMissing((id) => rows.some((row) => row.id === id));
    expect(move(1, 'ArrowUp')).toBe(0);
    expect(rows.map((row) => row.id)).toEqual(['3', '2', '1', '0']);
    expect(states()).toEqual([true, true, true, false]);
  });
});
