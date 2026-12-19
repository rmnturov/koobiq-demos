import { InputModalityDetector } from '@angular/cdk/a11y';
import { Directive } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { KbqContentPanelContainer } from '@koobiq/components/content-panel';
import { AgGridAngular } from 'ag-grid-angular';
import {
  CellFocusedEvent,
  CellKeyDownEvent,
  ColumnResizedEvent,
  GridApi,
  GridReadyEvent,
  GridSizeChangedEvent,
  NavigateToNextCellParams,
  NavigateToNextHeaderParams,
  RowClickedEvent,
  SELECTION_COLUMN_ID,
} from 'ag-grid-community';
import { vi } from 'vitest';
import { AlertRow, OBJECT_SIGNAL_ROWS, ObjectSignalRow } from './grid-cell-edit.data';
import { GridCellEditDemo } from './grid-cell-edit.demo';
import { ObjectSignalsGrid } from './object-signals-grid';
import { navigateRows } from './grid-selection';
import { GridTabStop } from './grid-tab-stop';

@Directive({
  selector: 'ag-grid-angular[testHeaderGrid]',
  providers: [{ provide: AgGridAngular, useExisting: HeaderGridStub }],
})
class HeaderGridStub {
  readonly column = {
    getColDef: () => ({}),
    isResizable: () => true,
    getActualWidth: () => 200,
    getMinWidth: () => 80,
    getMaxWidth: () => 400,
    getPinned: (): 'left' | 'right' | null => null,
  };
  readonly previous = { ...this.column };
  readonly next = { ...this.column };
  readonly api = {
    getDisplayedColBefore: () => this.previous,
    getDisplayedColAfter: () => this.next,
    getDisplayedRowCount: () => 1,
    getAllDisplayedColumns: () => [this.previous, this.column, this.next],
    getAllGridColumns: () => [this.previous, this.column, { hidden: true }, this.next],
    moveColumns: vi.fn(),
    ensureColumnVisible: vi.fn(),
    setFocusedHeader: vi.fn(),
    getColumn: () => this.column,
    getGridOption: () => false,
    getHorizontalPixelRange: () => ({ left: 100, right: 158 }),
    setColumnWidths: vi.fn(),
  };
}

describe('grid cell edit navigation', () => {
  function headerGrid() {
    TestBed.overrideComponent(GridCellEditDemo, {
      set: {
        imports: [GridTabStop, HeaderGridStub],
        template: `
          <div demoGridTabStop>
            <ag-grid-angular testHeaderGrid>
              <div class="ag-header-viewport">
                <div class="ag-header-cell" col-id="system" tabindex="-1"></div>
              </div>
              <div class="ag-center-cols-viewport"></div>
              <div class="ag-body-horizontal-scroll-viewport"></div>
            </ag-grid-angular>
          </div>
        `,
      },
    });
    const fixture = TestBed.createComponent(GridCellEditDemo);
    fixture.detectChanges();
    const grid = fixture.debugElement
      .query(By.directive(HeaderGridStub))
      .injector.get(HeaderGridStub);
    const header: HTMLElement = fixture.nativeElement.querySelector('.ag-header-cell');
    header.focus();
    const press = (key: string, shiftKey: boolean, altKey = false) => {
      const event = new KeyboardEvent('keydown', {
        key,
        altKey,
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      header.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(header);
    };
    return { ...grid, press, element: fixture.nativeElement as HTMLElement };
  }

  it('moves one visible column at a time and keeps focus on its header', () => {
    const { api, column, press } = headerGrid();
    press('ArrowRight', true);
    press('ArrowLeft', true);
    expect(api.moveColumns.mock.calls).toEqual([
      [[column], 3],
      [[column], 0],
    ]);
    expect(api.ensureColumnVisible).toHaveBeenCalledWith(column);
    expect(api.setFocusedHeader).toHaveBeenCalledWith(column);
    expect(api.setColumnWidths).not.toHaveBeenCalled();
  });

  it('keeps the header and scrollbar aligned when moving immediately after a resize', () => {
    const { api, element, press } = headerGrid();
    const header = element.querySelector<HTMLElement>('.ag-header-viewport')!;
    const body = element.querySelector<HTMLElement>('.ag-center-cols-viewport')!;
    const scrollbar = element.querySelector<HTMLElement>('.ag-body-horizontal-scroll-viewport')!;
    header.scrollLeft = body.scrollLeft = scrollbar.scrollLeft = 314;
    api.ensureColumnVisible.mockImplementation(() => {
      body.scrollLeft = 0;
    });

    press('ArrowLeft', true);

    expect(header.scrollLeft).toBe(body.scrollLeft);
    expect(scrollbar.scrollLeft).toBe(body.scrollLeft);
  });

  it('does not move fixed columns or cross locked and pinned neighbors', () => {
    const { api, column, previous, next, press } = headerGrid();
    previous.getColDef = () => ({ lockPosition: 'left' });
    next.getPinned = () => 'right';
    press('ArrowLeft', true);
    press('ArrowRight', true);
    column.getColDef = () => ({ suppressMovable: true });
    next.getPinned = () => null;
    press('ArrowRight', true);
    expect(api.moveColumns).not.toHaveBeenCalled();
  });

  it('keeps links and checkboxes in place during keyboard moves', () => {
    const demo = TestBed.createComponent(GridCellEditDemo).componentInstance;
    expect(demo['incidentColumnDefs'][0]).toMatchObject({ field: 'title', suppressMovable: true });
    expect(demo['selectionColumnDef'].suppressMovable).toBe(true);
    expect(demo['alertColumnDefs'][0].suppressMovable).not.toBe(true);
  });

  it('resizes only the focused header by 2 or 20 pixels, respecting pinned space', () => {
    const { api, column, press } = headerGrid();
    press('ArrowRight', false, true);
    press('ArrowLeft', true, true);
    column.getPinned = () => 'left';
    press('ArrowRight', true, true);
    column.isResizable = () => false;
    press('ArrowLeft', true, true);
    expect(api.moveColumns).not.toHaveBeenCalled();
    expect(api.setColumnWidths.mock.calls).toEqual(
      [202, 180, 208].map((newWidth) => [[{ key: column, newWidth }], true, 'uiColumnResized']),
    );
  });

  it('visits header, body and settings in order and reverses with Shift+Tab', () => {
    TestBed.overrideComponent(GridCellEditDemo, {
      set: {
        imports: [GridTabStop, HeaderGridStub],
        template: `
          <div demoGridTabStop (gridBodyFocus)="cell.focus()">
            <ag-grid-angular testHeaderGrid>
              <div class="ag-header-cell" role="columnheader" tabindex="-1"></div>
              <div #cell role="gridcell" tabindex="-1"><input type="checkbox" /></div>
              <button class="kbq-settings-menu-trigger"></button>
            </ag-grid-angular>
            <span #gridTabEnd tabindex="0"></span>
          </div>
        `,
      },
    });
    const fixture = TestBed.createComponent(GridCellEditDemo);
    fixture.detectChanges();
    const grid = fixture.debugElement
      .query(By.directive(HeaderGridStub))
      .injector.get(HeaderGridStub);
    const host: HTMLElement = fixture.nativeElement;
    const entry = host.querySelector<HTMLElement>('[demoGridTabStop]')!;
    const header = host.querySelector<HTMLElement>('.ag-header-cell')!;
    const settings = host.querySelector('button')!;
    const cell = host.querySelector<HTMLElement>('[role="gridcell"]')!;
    grid.api.setFocusedHeader.mockImplementation(() => header.focus());
    const tab = (shiftKey = false) =>
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }),
      );

    const end = host.querySelector('span')!;
    entry.focus();
    expect(grid.api.setFocusedHeader).toHaveBeenCalledWith(grid.previous);
    expect(document.activeElement).toBe(header);
    expect(tab()).toBe(false);
    expect(document.activeElement).toBe(cell);
    expect(tab()).toBe(false);
    expect(document.activeElement).toBe(settings);
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(end);

    end.blur();
    end.focus();
    expect(document.activeElement).toBe(settings);
    expect(tab(true)).toBe(false);
    expect(document.activeElement).toBe(cell);
    cell.querySelector('input')!.focus();
    expect(tab(true)).toBe(false);
    expect(document.activeElement).toBe(header);
    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(entry);

    grid.api.getDisplayedRowCount = () => 0;
    header.focus();
    expect(tab()).toBe(false);
    expect(document.activeElement).toBe(settings);
    expect(tab(true)).toBe(false);
    expect(document.activeElement).toBe(header);
  });

  it('reaches settings from the last header and leaves Tab inside the settings dialog', () => {
    TestBed.overrideComponent(GridCellEditDemo, {
      set: {
        imports: [GridTabStop],
        template: `
          <div demoGridTabStop (gridTab)="$event.preventDefault()">
            <div class="ag-header-cell ag-column-last" tabindex="-1"></div>
            <button class="kbq-settings-menu-trigger"></button>
            <div class="kbq-settings-menu-panel"><input /></div>
          </div>
        `,
      },
    });
    const fixture = TestBed.createComponent(GridCellEditDemo);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const key = (key: string) =>
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    host.querySelector('.ag-header-cell')!.dispatchEvent(key('ArrowRight'));
    expect(document.activeElement).toBe(host.querySelector('button'));
    expect(host.querySelector('input')!.dispatchEvent(key('Tab'))).toBe(true);
  });

  it('lets the settings menu handle Escape before the content panel', () => {
    TestBed.overrideComponent(ObjectSignalsGrid, {
      set: {
        imports: [],
        template: `<div #panelContainer><button class="kbq-settings-menu-trigger" aria-expanded="true"></button></div>`,
      },
    });
    const fixture = TestBed.createComponent(ObjectSignalsGrid);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component['quickViewObject'].set(OBJECT_SIGNAL_ROWS[0]);
    const panel = { close: vi.fn() } as unknown as KbqContentPanelContainer;
    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    component['onPanelEscape'](escape, panel);
    expect(panel.close).not.toHaveBeenCalled();
    expect(escape.defaultPrevented).toBe(false);
    fixture.nativeElement.querySelector('button').setAttribute('aria-expanded', 'false');
    component['onPanelEscape'](escape, panel);
    expect(panel.close).toHaveBeenCalledOnce();
    expect(escape.defaultPrevented).toBe(true);
  });

  it('enters the first displayed row of the checkbox grid with keyboard focus', () => {
    const component = TestBed.createComponent(GridCellEditDemo).componentInstance;
    const first = { colId: SELECTION_COLUMN_ID };
    const api = {
      getAllDisplayedColumns: () => [first],
      getDisplayedRowCount: () => 1,
      ensureColumnVisible: vi.fn(),
      setFocusedCell: vi.fn(),
    } as unknown as GridApi<AlertRow>;

    component['alertNavigationInput'].set('pointer');
    component['onAlertGridEntry'](api);
    expect(component['alertNavigationInput']()).toBe('keyboard');
    expect(api.setFocusedCell).toHaveBeenCalledWith(0, first);
  });

  function grid(independent = false) {
    const fixture = TestBed.createComponent(ObjectSignalsGrid);
    fixture.componentRef.setInput('independent', independent);
    return fixture.componentInstance;
  }

  function connectGrid(component: ObjectSignalsGrid) {
    const nodes = OBJECT_SIGNAL_ROWS.map((data, rowIndex) => ({
      id: data.id,
      data,
      rowIndex,
      updateData: vi.fn(),
    }));
    const api = {
      getFocusedCell: vi.fn(
        (): { rowIndex: number; column?: { getColId: () => string } } | null => ({ rowIndex: 1 }),
      ),
      getDisplayedRowCount: () => nodes.length,
      getDisplayedRowAtIndex: (index: number) => nodes.find((node) => node.rowIndex === index),
      getAllDisplayedColumns: vi.fn(() =>
        component['columnDefs'].map(({ field }) => ({ getColId: () => field })),
      ),
      getRowNode: (id: string) => nodes.find((node) => node.data.id === id),
      ensureIndexVisible: vi.fn(),
      ensureColumnVisible: vi.fn(),
      setFocusedCell: vi.fn(),
      setFocusedHeader: vi.fn(),
      setGridAriaProperty: vi.fn(),
    };
    component['onGridReady']({ api } as unknown as GridReadyEvent<ObjectSignalRow>);
    return api;
  }

  it.each([false, true])(
    'pins the checkbox and object link first (independent focus: %s)',
    (independent) => {
      const component = grid(independent);
      const locked = {
        pinned: 'left',
        lockPinned: true,
        lockPosition: 'left',
        suppressMovable: true,
      };
      const selection = independent
        ? component['selectionColumnDef']
        : component['sortableSelectionColumnDef'];
      expect(selection).toMatchObject({ ...locked, resizable: false });
      const [object, ...details] = component['columnDefs'];
      expect(object).toMatchObject({ ...locked, field: 'system', lockVisible: true });
      expect(object.hide).not.toBe(true);
      expect(details.every((column) => !column.pinned)).toBe(true);
    },
  );

  it('restores the resized object column when the panel releases space', () => {
    const component = grid();
    let width = 208;
    const object = {
      getColId: () => 'system',
      getActualWidth: () => width,
      getMinWidth: () => 80,
    };
    const api = {
      getColumn: (id: string) => (id === 'system' ? object : { getActualWidth: () => 56 }),
      setColumnWidths: ([change]: { newWidth: number }[]) => (width = change.newWidth),
    };
    const resizeGrid = (clientWidth: number) =>
      component['onGridSizeChanged']({
        api,
        clientWidth,
      } as unknown as GridSizeChangedEvent<ObjectSignalRow>);

    resizeGrid(1040);
    width = 540;
    component['onColumnResized']({
      api,
      columns: [object],
      source: 'uiColumnResized',
    } as unknown as ColumnResizedEvent<ObjectSignalRow>);
    resizeGrid(420);
    expect(width).toBeLessThanOrEqual(420 - 56 - 50);
    resizeGrid(1040);
    expect(width).toBe(540);
  });

  it.each([false, true])(
    'moves Shift+Tab from a row to its own header with quick view open (independent focus: %s)',
    (independent) => {
      const component = grid(independent);
      const api = connectGrid(component);
      component['onCellKeyDown']({
        event: new KeyboardEvent('keydown', { key: 'Enter' }),
        column: { getColId: () => 'system' },
        data: OBJECT_SIGNAL_ROWS[1],
      } as unknown as CellKeyDownEvent<ObjectSignalRow>);
      api.getFocusedCell.mockReturnValue(null);
      const cell = document.createElement('div');
      cell.setAttribute('role', 'gridcell');
      cell.addEventListener('keydown', (event) => component['onTab'](event));
      const back = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true });
      cell.dispatchEvent(back);
      expect(back.defaultPrevented).toBe(true);
      expect(api.setFocusedHeader).toHaveBeenCalledWith(SELECTION_COLUMN_ID);
      expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[1]);
    },
  );

  it('returns from the header to the active row in the sorted view', () => {
    const component = grid();
    const api = connectGrid(component);
    component['onEntryFocus']();
    const active = api.getDisplayedRowAtIndex(0)!;
    component['onCellKeyDown']({
      event: new KeyboardEvent('keydown', { key: 'Enter' }),
      column: { getColId: () => 'system' },
      data: active.data,
    } as unknown as CellKeyDownEvent<ObjectSignalRow>);
    expect(api.setFocusedCell).toHaveBeenLastCalledWith(0, 'system');
    api.getFocusedCell.mockReturnValue({ rowIndex: 0 });

    const back = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true });
    component['onTab'](back);
    expect(back.defaultPrevented).toBe(true);
    expect(api.setFocusedHeader).toHaveBeenCalledWith(SELECTION_COLUMN_ID);

    // Sorting moves the active object to the fourth displayed row.
    api.getDisplayedRowAtIndex(3)!.rowIndex = 0;
    active.rowIndex = 3;

    component['onEntryFocus']();
    expect(api.setFocusedCell).toHaveBeenLastCalledWith(3, 'system');
    expect(component['navigationMode']()).toBe('row');
    expect(component['quickViewObject']()).toBe(active.data);

    component['onPanelOpenedChange'](false);
    component['onEntryFocus']();
    expect(api.setFocusedCell).toHaveBeenLastCalledWith(0, 'system');
    expect(component['quickViewObject']()).toBeNull();
  });

  it.each([false, true])(
    'returns to the active row with ArrowDown only in row mode (independent focus: %s)',
    (independent) => {
      const component = grid(independent);
      const api = connectGrid(component);
      component['onCellKeyDown']({
        event: new KeyboardEvent('keydown', { key: 'Enter' }),
        column: { getColId: () => 'system' },
        data: OBJECT_SIGNAL_ROWS[2],
      } as unknown as CellKeyDownEvent<ObjectSignalRow>);
      api.setFocusedCell.mockClear();

      const nextHeaderPosition = { headerRowIndex: -1, column: {} };
      const down = () =>
        component['navigateByHeader']({
          api,
          event: new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }),
          key: 'ArrowDown',
          nextHeaderPosition,
        } as unknown as NavigateToNextHeaderParams<ObjectSignalRow>);
      expect(down()).toBeNull();
      expect(api.setFocusedCell).toHaveBeenLastCalledWith(2, 'system');
      expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[2]);

      component['navigationMode'].set('cell');
      api.setFocusedCell.mockClear();
      expect(down()).toBe(nextHeaderPosition);
      expect(api.setFocusedCell).not.toHaveBeenCalled();
      expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[2]);
    },
  );

  it('allows ArrowUp into the same column header in cell mode for both grids', () => {
    const column = { getColId: () => 'event' };
    const nextCellPosition = { rowIndex: -1, column };
    for (const independent of [false, true]) {
      const component = grid(independent);
      const api = connectGrid(component);
      const up = {
        api,
        key: 'ArrowUp',
        previousCellPosition: { rowIndex: 0, column },
        nextCellPosition,
      } as unknown as NavigateToNextCellParams<ObjectSignalRow>;
      expect(component['navigateByArrow'](up)).toBeNull();
      component['onTab'](new KeyboardEvent('keydown', { key: 'Tab' }));
      expect(component['navigateByArrow'](up)).toBe(nextCellPosition);
    }
  });

  it('keeps the panel closed on entry, ArrowDown from the header and row navigation', () => {
    const component = grid();
    const api = connectGrid(component);
    const first = { headerRowIndex: -1, column: {} };
    component['onEntryFocus']();
    expect(api.setFocusedCell).toHaveBeenLastCalledWith(0, 'system');
    expect(component['quickViewObject']()).toBeNull();
    expect(
      component['navigateByHeader']({
        api,
        event: new KeyboardEvent('keydown', { key: 'ArrowDown' }),
        key: 'ArrowDown',
        nextHeaderPosition: first,
      } as unknown as NavigateToNextHeaderParams<ObjectSignalRow>),
    ).toBe(first);
    expect(component['quickViewObject']()).toBeNull();
    const next = component['navigateByArrow']({
      api,
      key: 'ArrowDown',
      previousCellPosition: { rowIndex: 0 },
      nextCellPosition: { rowIndex: 1 },
    } as unknown as NavigateToNextCellParams<ObjectSignalRow>);
    expect(next?.rowIndex).toBe(1);
    expect(component['quickViewObject']()).toBeNull();
    expect(api.getDisplayedRowAtIndex(1)!.updateData).not.toHaveBeenCalled();
  });

  it.each(['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp'])(
    'updates only an open, linked panel on %s and ignores range selection',
    (key) => {
      for (const independent of [false, true]) {
        const component = grid(independent);
        const api = connectGrid(component);
        const move = (shiftKey: boolean) =>
          component['onCellKeyDown']({
            api,
            rowIndex: 0,
            event: new KeyboardEvent('keydown', { key, shiftKey }),
          } as unknown as CellKeyDownEvent<ObjectSignalRow>);
        move(false);
        expect(component['quickViewObject']()).toBeNull();
        component['quickViewObject'].set(OBJECT_SIGNAL_ROWS[0]);
        move(true);
        expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[0]);
        move(false);
        expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[independent ? 0 : 1]);
      }
    },
  );

  it('keeps selection clicks separate from opening an object', () => {
    const component = grid();
    connectGrid(component);
    const click = (index: number, modifiers: MouseEventInit) =>
      component['onRowClicked']({
        data: OBJECT_SIGNAL_ROWS[index],
        event: new MouseEvent('click', modifiers),
      } as unknown as RowClickedEvent<ObjectSignalRow>);

    click(0, { metaKey: true });
    expect(component['quickViewObject']()).toBeNull();
    click(1, {});
    expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[1]);
    click(2, { shiftKey: true });
    click(3, { ctrlKey: true });
    expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[1]);
  });

  it('moves the preview with row navigation and keeps it pinned during cell navigation', () => {
    const component = grid();
    const api = connectGrid(component);
    const active = component['rowClassRules'][
      'grid-cell-edit-demo__row--quick-view-active'
    ] as (params: { data: ObjectSignalRow }) => boolean;
    const down = (rowIndex: number) => {
      const next = component['navigateByArrow']({
        api,
        key: 'ArrowDown',
        previousCellPosition: { rowIndex },
        nextCellPosition: { rowIndex: rowIndex + 1 },
      } as unknown as NavigateToNextCellParams<ObjectSignalRow>);
      expect(next?.rowIndex).toBe(rowIndex + 1);
      api.getFocusedCell.mockReturnValue({ rowIndex: rowIndex + 1 });
      component['onCellFocused']({ rowIndex: rowIndex + 1 } as CellFocusedEvent<ObjectSignalRow>);
      component['onCellKeyDown']({
        api,
        rowIndex,
        event: new KeyboardEvent('keydown', { key: 'ArrowDown' }),
      } as unknown as CellKeyDownEvent<ObjectSignalRow>);
    };

    component['onEntryFocus']();
    component['onCellKeyDown']({
      event: new KeyboardEvent('keydown', { key: 'Enter' }),
      column: { getColId: () => 'system' },
      data: OBJECT_SIGNAL_ROWS[0],
    } as unknown as CellKeyDownEvent<ObjectSignalRow>);
    expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[0]);
    down(0);
    expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[1]);
    expect(active({ data: OBJECT_SIGNAL_ROWS[0] })).toBe(false);

    component['onTab'](new KeyboardEvent('keydown', { key: 'Tab' }));
    down(1);
    expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[1]);
    expect(active({ data: OBJECT_SIGNAL_ROWS[1] })).toBe(true);
    expect(active({ data: OBJECT_SIGNAL_ROWS[2] })).toBe(false);

    component['onTab'](new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true }));
    expect(api.setFocusedCell).toHaveBeenLastCalledWith(1, 'system');
    component['onPanelOpenedChange'](false);
    expect(component['quickViewObject']()).toBeNull();
    expect(active({ data: OBJECT_SIGNAL_ROWS[1] })).toBe(false);
    down(1);
    expect(component['quickViewObject']()).toBeNull();
    expect(active({ data: OBJECT_SIGNAL_ROWS[2] })).toBe(false);
  });

  it('switches between row and cell navigation with Tab and Shift+Tab', () => {
    const component = grid();
    const api = connectGrid(component);
    const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    component['onTab'](tab);
    expect(component['navigationMode']()).toBe('cell');
    expect(api.setFocusedCell).toHaveBeenCalledWith(1, 'system');
    expect(tab.defaultPrevented).toBe(true);
    const exit = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    component['onTab'](exit);
    expect(exit.defaultPrevented).toBe(false);
    component['onEntryFocus'](true);
    expect(component['navigationMode']()).toBe('cell');
    expect(component['quickViewObject']()).toBeNull();
    const reverse = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true });
    component['onTab'](reverse);
    expect(component['navigationMode']()).toBe('row');
    expect(reverse.defaultPrevented).toBe(true);
  });

  it('returns from settings to the last focused row on Shift+Tab', () => {
    const component = grid(true);
    const api = connectGrid(component);
    component['onCellFocused']({ rowIndex: 2 } as CellFocusedEvent<ObjectSignalRow>);
    component['navigationInput'].set('pointer');
    component['onEntryFocus'](true);
    expect(api.setFocusedCell).toHaveBeenCalledWith(2, 'system');
    expect(component['navigationInput']()).toBe('keyboard');
    expect(component['navigationMode']()).toBe('row');
  });

  it.each([false, true])(
    'restores the original cell after rows move while focus is in the panel (independent: %s)',
    (independent) => {
      const component = grid(independent);
      const api = connectGrid(component);
      component['quickViewObject'].set(OBJECT_SIGNAL_ROWS[0]);
      component['navigationMode'].set('cell');
      const source = { rowIndex: 1, column: { getColId: () => 'event' } };
      api.getFocusedCell.mockReturnValue(source);
      component['onCellFocused'](source as CellFocusedEvent<ObjectSignalRow>);
      component['onTab'](new KeyboardEvent('keydown', { key: 'Tab' }));

      const original = api.getDisplayedRowAtIndex(1)!;
      api.getDisplayedRowAtIndex(3)!.rowIndex = 1;
      original.rowIndex = 3;
      api.getFocusedCell.mockReturnValue(null);
      component['onEntryFocus'](true);
      expect(api.setFocusedCell).toHaveBeenLastCalledWith(3, 'event');
      expect(component['navigationMode']()).toBe('cell');
      expect(component['quickViewObject']()).toBe(OBJECT_SIGNAL_ROWS[0]);
    },
  );

  it('uses the nearest remaining row when the last focused row disappears', () => {
    const component = grid();
    const api = connectGrid(component);
    const last = api.getDisplayedRowCount() - 1;
    const source = { rowIndex: last, column: { getColId: () => 'system' } };
    component['onCellFocused'](source as CellFocusedEvent<ObjectSignalRow>);
    api.getDisplayedRowCount = () => last;
    api.getRowNode = () => undefined;
    component['onEntryFocus'](true);
    expect(api.setFocusedCell).toHaveBeenCalledWith(last - 1, 'system');
  });

  it('returns to the object cell if the original column was hidden in settings', () => {
    const component = grid();
    const api = connectGrid(component);
    component['navigationMode'].set('cell');
    component['onCellFocused']({
      rowIndex: 2,
      column: { getColId: () => 'event' },
    } as CellFocusedEvent<ObjectSignalRow>);
    api.getAllDisplayedColumns.mockReturnValue([{ getColId: () => 'system' }]);
    component['onEntryFocus'](true);
    expect(api.setFocusedCell).toHaveBeenLastCalledWith(2, 'system');
    expect(component['navigationMode']()).toBe('cell');
  });

  it('returns to the header when no rows remain', () => {
    const component = grid();
    const api = connectGrid(component);
    component['onCellFocused']({ rowIndex: 0 } as CellFocusedEvent<ObjectSignalRow>);
    api.getDisplayedRowCount = () => 0;
    component['onEntryFocus'](true);
    expect(api.setFocusedHeader).toHaveBeenCalledWith('system');
    expect(api.setFocusedCell).not.toHaveBeenCalled();
  });

  it.each(['keyboard', 'mouse'])('restores cell focus when the panel closes by %s', (input) => {
    TestBed.overrideProvider(InputModalityDetector, { useValue: { mostRecentModality: input } });
    TestBed.overrideComponent(ObjectSignalsGrid, {
      set: {
        imports: [],
        template: `<div #panelContainer tabindex="-1"><div #quickViewPanel><button>×</button></div></div>`,
      },
    });
    const fixture = TestBed.createComponent(ObjectSignalsGrid);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const api = connectGrid(component);
    component['quickViewObject'].set(OBJECT_SIGNAL_ROWS[0]);
    component['navigationMode'].set('cell');
    component['onCellFocused']({
      rowIndex: 1,
      column: { getColId: () => 'event' },
    } as CellFocusedEvent<ObjectSignalRow>);

    // WebKit focuses the container when the user clicks the close button.
    fixture.nativeElement.querySelector(input === 'mouse' ? '[tabindex]' : 'button').focus();
    component['onPanelOpenedChange'](false);
    expect(api.setFocusedCell).toHaveBeenLastCalledWith(1, 'event');
    expect(component['navigationInput']()).toBe(input === 'mouse' ? 'pointer' : 'keyboard');
    expect(component['navigationMode']()).toBe('cell');
    expect(component['quickViewObject']()).toBeNull();
  });

  it.each([false, true])(
    'keeps focus in the grid when closing the panel from a cell (independent: %s)',
    (independent) => {
      const component = grid(independent);
      const api = connectGrid(component);
      component['quickViewObject'].set(OBJECT_SIGNAL_ROWS[0]);
      component['navigationMode'].set('cell');
      component['onPanelOpenedChange'](false);
      expect(component['quickViewObject']()).toBeNull();
      expect(component['navigationMode']()).toBe('cell');
      expect(api.setFocusedCell).not.toHaveBeenCalled();
    },
  );

  it('scrolls from a pinned column in row mode and moves focus in cell mode', () => {
    const component = grid();
    const api = connectGrid(component);
    const host = document.createElement('ag-grid-angular');
    const cell = document.createElement('div');
    cell.setAttribute('role', 'gridcell');
    const viewport = document.createElement('div');
    viewport.className = 'ag-center-cols-viewport';
    host.append(cell, viewport);
    const next = { rowIndex: 1, column: { id: 'event' } };
    const navigate = vi.fn((event: KeyboardEvent) =>
      component['navigateByArrow']({
        api,
        key: event.key,
        event,
        previousCellPosition: { rowIndex: 1, column: { id: 'system' } },
        nextCellPosition: next,
      } as unknown as NavigateToNextCellParams<ObjectSignalRow>),
    );
    cell.addEventListener('keydown', navigate);
    const press = (key: string) => cell.dispatchEvent(new KeyboardEvent('keydown', { key }));

    press('ArrowRight');
    expect(navigate).toHaveLastReturnedWith(null);
    expect(viewport.scrollLeft).toBeGreaterThan(0);
    press('ArrowLeft');
    expect(viewport.scrollLeft).toBe(0);
    expect(component['quickViewObject']()).toBeNull();

    component['navigationMode'].set('cell');
    press('ArrowRight');
    expect(navigate).toHaveLastReturnedWith(next);
    expect(viewport.scrollLeft).toBe(0);
  });

  it('keeps the column on vertical arrows and stops at row boundaries', () => {
    const column = { id: 'previous' };
    const previousCellPosition = { rowIndex: 1, column };
    const params = {
      key: 'ArrowDown',
      previousCellPosition,
      nextCellPosition: { rowIndex: 2, column: { id: 'next' } },
      api: { getDisplayedRowCount: () => 3 },
    };
    expect(navigateRows(params as unknown as NavigateToNextCellParams)).toEqual({
      ...previousCellPosition,
      rowIndex: 2,
    });
    expect(
      navigateRows({ ...params, key: 'ArrowRight' } as unknown as NavigateToNextCellParams),
    ).toBeNull();
    expect(
      navigateRows({
        ...params,
        nextCellPosition: { rowIndex: 3 },
      } as unknown as NavigateToNextCellParams),
    ).toBeNull();
  });

  it('toggles quick view with Enter and marks only its row in independent mode', () => {
    const component = grid(true);
    const row = OBJECT_SIGNAL_ROWS[0];
    const enter = () => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      component['onCellKeyDown']({
        event,
        data: row,
        column: { getColId: () => 'system' },
      } as unknown as CellKeyDownEvent<ObjectSignalRow>);
      expect(event.defaultPrevented).toBe(true);
    };
    const rule = component['rowClassRules'][
      'grid-cell-edit-demo__row--quick-view-active'
    ] as (params: { data: ObjectSignalRow }) => boolean;
    enter();
    expect(component['quickViewObject']()).toBe(row);
    expect(rule({ data: row })).toBe(true);
    expect(rule({ data: OBJECT_SIGNAL_ROWS[1] })).toBe(false);
    enter();
    expect(component['quickViewObject']()).toBeNull();
    expect(rule({ data: row })).toBe(false);
  });

  it('ignores Enter in non-object cells in cell navigation mode', () => {
    const component = grid(true);
    component['navigationMode'].set('cell');
    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    component['onCellKeyDown']({
      event,
      data: OBJECT_SIGNAL_ROWS[0],
      column: { getColId: () => 'status' },
    } as unknown as CellKeyDownEvent<ObjectSignalRow>);
    expect(event.defaultPrevented).toBe(false);
    expect(component['quickViewObject']()).toBeNull();
  });
});
