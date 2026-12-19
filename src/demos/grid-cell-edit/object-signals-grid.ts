import { InputModalityDetector } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { KbqAgGridThemeModule } from '@koobiq/ag-grid-angular-theme';
import { KbqContentPanelContainer, KbqContentPanelModule } from '@koobiq/components/content-panel';
import { KbqDd, KbqDl, KbqDt } from '@koobiq/components/dl';
import { AgGridAngular } from 'ag-grid-angular';
import {
  CellFocusedEvent,
  CellKeyDownEvent,
  CellPosition,
  ColDef,
  Column,
  ColumnResizedEvent,
  FullWidthCellKeyDownEvent,
  GetRowIdParams,
  GridApi,
  GridReadyEvent,
  GridSizeChangedEvent,
  HeaderPosition,
  NavigateToNextCellParams,
  NavigateToNextHeaderParams,
  RowClassRules,
  RowClickedEvent,
  SELECTION_COLUMN_ID,
} from 'ag-grid-community';
import { ObjectLinkCellRenderer } from './grid-cell-renderers';
import { OBJECT_SIGNAL_ROWS, ObjectSignalRow } from './grid-cell-edit.data';
import {
  COLUMNS_SETTINGS_MENU_ITEMS,
  navigateRows,
  ROW_SELECTION,
  SELECTION_COLUMN,
} from './grid-selection';
import { GridShiftSelectionDirective } from './grid-shift-selection';
import { GridTabStop, isNavigationKey } from './grid-tab-stop';

const OBJECT_COLUMN = 'system';
const OBJECT_COLUMN_WIDTH = 208;
// AG Grid reserves 50 px for the scrolling columns, plus the outer grid borders.
const SCROLLABLE_GRID_WIDTH = 52;
const SORTABLE_SELECTION_COLUMN_WIDTH = 56;
const FIXED_START_COLUMN = {
  pinned: 'left',
  lockPinned: true,
  lockPosition: 'left',
  suppressMovable: true,
  lockVisible: true,
} as const;

type NavigationMode = 'row' | 'cell';
type NavigationInput = 'keyboard' | 'pointer';

interface GridBodyFocus {
  rowId: string;
  rowIndex: number;
  columnId: string;
  mode: NavigationMode;
}

@Component({
  selector: 'demo-object-signals-grid',
  imports: [
    AgGridAngular,
    GridShiftSelectionDirective,
    GridTabStop,
    KbqAgGridThemeModule,
    KbqContentPanelModule,
    KbqDl,
    KbqDt,
    KbqDd,
  ],
  templateUrl: './object-signals-grid.html',
  styleUrl: './object-signals-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ObjectSignalsGrid {
  readonly independent = input(false);

  protected readonly entryLabel = computed(() =>
    this.independent()
      ? 'Независимая навигация по строкам и ячейкам'
      : 'Навигация по строкам и ячейкам',
  );
  protected readonly gridLabel = computed(() =>
    this.independent()
      ? 'Сигналы безопасности с независимыми состояниями строки'
      : 'Сигналы безопасности с навигацией по строкам и ячейкам',
  );
  protected readonly navigationMode = signal<NavigationMode>('row');
  protected readonly isRowNavigation = computed(() => this.navigationMode() === 'row');
  protected readonly navigationInput = signal<NavigationInput>('keyboard');
  protected readonly quickViewObject = signal<ObjectSignalRow | null>(null);
  protected readonly rows = OBJECT_SIGNAL_ROWS;
  protected readonly defaultColDef: ColDef<ObjectSignalRow> = {
    sortable: false,
    resizable: true,
    minWidth: 80,
  };
  protected readonly rowSelection = ROW_SELECTION;
  protected readonly columnsSettingsMenuItems = COLUMNS_SETTINGS_MENU_ITEMS;
  protected readonly selectionColumnDef = { ...SELECTION_COLUMN, ...FIXED_START_COLUMN };
  protected readonly sortableDefaultColDef = { ...this.defaultColDef, sortable: true };
  protected readonly sortableSelectionColumnDef = {
    ...this.selectionColumnDef,
    sortable: true,
    width: SORTABLE_SELECTION_COLUMN_WIDTH,
    minWidth: SORTABLE_SELECTION_COLUMN_WIDTH,
    maxWidth: SORTABLE_SELECTION_COLUMN_WIDTH,
  };
  protected readonly getRowId = ({ data }: GetRowIdParams<ObjectSignalRow>): string => data.id;
  protected readonly columnDefs: ColDef<ObjectSignalRow>[] = [
    {
      field: OBJECT_COLUMN,
      headerName: 'Система / объект',
      width: OBJECT_COLUMN_WIDTH,
      cellRenderer: ObjectLinkCellRenderer,
      cellRendererParams: {
        openObjectDetails: (row: ObjectSignalRow) => this.activateObject(row),
      },
      ...FIXED_START_COLUMN,
    },
    { field: 'event', headerName: 'Событие безопасности', width: 320 },
    { field: 'severity', headerName: 'Уровень опасности', width: 176 },
    { field: 'status', headerName: 'Статус', width: 176 },
  ];
  protected readonly rowClassRules: RowClassRules<ObjectSignalRow> = {
    'grid-cell-edit-demo__row--quick-view-active': ({ data }) =>
      !!data && data.id === this.quickViewObject()?.id,
  };

  private readonly panel = viewChild<unknown, ElementRef<HTMLElement>>('quickViewPanel', {
    read: ElementRef,
  });
  private readonly panelContainer = viewChild<unknown, ElementRef<HTMLElement>>('panelContainer', {
    read: ElementRef,
  });
  private readonly inputModality = inject(InputModalityDetector);
  private api?: GridApi<ObjectSignalRow>;
  private lastBodyFocus?: GridBodyFocus;
  private gridWidth = 0;
  private preferredObjectColumnWidth = OBJECT_COLUMN_WIDTH;

  protected onGridReady({ api }: GridReadyEvent<ObjectSignalRow>): void {
    this.api = api;
    api.setGridAriaProperty('label', this.gridLabel());
  }

  protected onGridSizeChanged({ api, clientWidth }: GridSizeChangedEvent<ObjectSignalRow>): void {
    if (!clientWidth) return;

    this.gridWidth = clientWidth;
    const column = api.getColumn(OBJECT_COLUMN);
    if (column) this.fitObjectColumn(api, column);
  }

  protected onColumnResized({ api, columns, source }: ColumnResizedEvent<ObjectSignalRow>): void {
    if (source !== 'uiColumnResized') return;

    const column = columns?.find((item) => item.getColId() === OBJECT_COLUMN);
    if (!column || column.getActualWidth() === this.fittedObjectColumnWidth(api, column)) return;

    this.preferredObjectColumnWidth = column.getActualWidth();
    this.fitObjectColumn(api, column);
  }

  protected onEntryFocus(restore = false): void {
    if (restore && this.lastBodyFocus) {
      this.restoreBodyFocus('keyboard');
      return;
    }

    this.navigationInput.set('keyboard');
    this.navigationMode.set('row');
    this.focusSystemCell(this.quickViewRowIndex() ?? 0);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (isNavigationKey(event.key)) this.navigationInput.set('keyboard');
  }

  protected onTab(event: KeyboardEvent): void {
    this.navigationInput.set('keyboard');
    const api = this.api;
    if (!api) return;

    const mode = this.navigationMode();
    if (mode === 'row' && event.shiftKey) {
      event.preventDefault();
      api.setFocusedHeader(SELECTION_COLUMN_ID);
      return;
    }

    const cell = api.getFocusedCell();
    if (mode === 'row' && cell) {
      this.navigationMode.set('cell');
      this.focusSystemCell(cell.rowIndex);
      event.preventDefault();
    } else if (event.shiftKey && cell) {
      this.navigationMode.set('row');
      this.focusSystemCell(
        this.independent() ? cell.rowIndex : (this.quickViewRowIndex() ?? cell.rowIndex),
      );
      event.preventDefault();
    } else if (cell) {
      this.rememberBodyFocus(cell.rowIndex, cell.column?.getColId() ?? OBJECT_COLUMN);
    } else {
      this.navigationMode.set('row');
    }
  }

  protected readonly navigateByArrow = (
    params: NavigateToNextCellParams<ObjectSignalRow>,
  ): CellPosition | null => {
    if (this.navigationMode() === 'row') return navigateRows(params);

    const next = params.nextCellPosition;
    if (params.key === 'ArrowUp' && next?.rowIndex === -1) return next;

    return next && next.rowIndex >= 0 && next.rowIndex < params.api.getDisplayedRowCount()
      ? next
      : null;
  };

  protected readonly navigateByHeader = ({
    event,
    key,
    nextHeaderPosition,
  }: NavigateToNextHeaderParams<ObjectSignalRow>): HeaderPosition | null => {
    if (
      key === 'ArrowDown' &&
      nextHeaderPosition?.headerRowIndex === -1 &&
      this.navigationMode() === 'row' &&
      this.focusQuickViewRow()
    ) {
      event.preventDefault();
      return null;
    }

    return nextHeaderPosition;
  };

  protected onCellFocused({ rowIndex, column }: CellFocusedEvent<ObjectSignalRow>): void {
    if (rowIndex === null || rowIndex < 0) return;

    this.rememberBodyFocus(
      rowIndex,
      (typeof column === 'string' ? column : column?.getColId()) ?? OBJECT_COLUMN,
    );
  }

  protected onCellKeyDown(
    params: CellKeyDownEvent<ObjectSignalRow> | FullWidthCellKeyDownEvent<ObjectSignalRow>,
  ): void {
    const { event, api } = params;
    if (!(event instanceof KeyboardEvent)) return;

    // AG Grid moves focus before cellKeyDown, including page jumps that bypass navigateToNextCell.
    if (
      this.quickViewObject() &&
      !this.independent() &&
      this.navigationMode() === 'row' &&
      !event.shiftKey &&
      ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)
    ) {
      const index = api.getFocusedCell()?.rowIndex;
      if (index != null && index !== params.rowIndex) {
        const row = api.getDisplayedRowAtIndex(index)?.data;
        if (row) this.setQuickView(row);
      }
      return;
    }

    if (
      event.key !== 'Enter' ||
      !('column' in params) ||
      !params.data ||
      (this.navigationMode() === 'cell' && params.column.getColId() !== OBJECT_COLUMN)
    ) {
      return;
    }

    event.preventDefault();
    this.activateObject(params.data);
  }

  protected onRowClicked({ data, event }: RowClickedEvent<ObjectSignalRow>): void {
    if (!data || this.navigationMode() !== 'row') return;
    if (event instanceof MouseEvent && (event.ctrlKey || event.metaKey || event.shiftKey)) return;

    const target = event?.target;
    if (
      target instanceof Element &&
      target.closest('.ag-selection-checkbox, .ag-checkbox-input-wrapper')
    ) {
      return;
    }

    this.activateObject(data);
  }

  protected onPanelEscape(event: Event, container: KbqContentPanelContainer): void {
    if (event.defaultPrevented || !this.quickViewObject()) return;

    // The settings menu processes Escape on the document, after the content panel.
    if (
      this.panelContainer()?.nativeElement.querySelector(
        '.kbq-settings-menu-trigger[aria-expanded="true"]',
      )
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    container.close();
  }

  protected onPanelOpenedChange(opened: boolean): void {
    if (opened) return;

    const container = this.panelContainer()?.nativeElement;
    const activeElement = container?.ownerDocument.activeElement;
    // In WebKit, the container receives focus when the close button is pressed with the pointer.
    const restoreFocus =
      activeElement &&
      (activeElement === container || this.panel()?.nativeElement.contains(activeElement));
    this.setQuickView(null);
    if (restoreFocus) {
      const modality = this.inputModality.mostRecentModality;
      this.restoreBodyFocus(modality === 'mouse' || modality === 'touch' ? 'pointer' : 'keyboard');
    }
  }

  private fitObjectColumn(api: GridApi<ObjectSignalRow>, column: Column): void {
    const newWidth = this.fittedObjectColumnWidth(api, column);
    if (newWidth !== column.getActualWidth()) {
      api.setColumnWidths([{ key: column, newWidth }]);
    }
  }

  private fittedObjectColumnWidth(api: GridApi<ObjectSignalRow>, column: Column): number {
    if (!this.gridWidth) return this.preferredObjectColumnWidth;

    const selectionWidth = api.getColumn(SELECTION_COLUMN_ID)?.getActualWidth() ?? 0;
    const availableWidth = this.gridWidth - selectionWidth - SCROLLABLE_GRID_WIDTH;
    return Math.max(
      column.getMinWidth(),
      Math.min(this.preferredObjectColumnWidth, availableWidth),
    );
  }

  private rememberBodyFocus(rowIndex: number, columnId: string): void {
    const row = this.api?.getDisplayedRowAtIndex(rowIndex)?.data;
    if (row)
      this.lastBodyFocus = { rowId: row.id, rowIndex, columnId, mode: this.navigationMode() };
  }

  private restoreBodyFocus(input: NavigationInput): void {
    const api = this.api;
    if (!api) return;

    const origin = this.lastBodyFocus;
    const mode = origin?.mode ?? 'row';
    const columnId =
      origin && api.getAllDisplayedColumns().some((column) => column.getColId() === origin.columnId)
        ? origin.columnId
        : OBJECT_COLUMN;
    this.navigationInput.set(input);
    this.navigationMode.set(mode);

    const rowCount = api.getDisplayedRowCount();
    if (rowCount === 0) {
      api.setFocusedHeader(columnId);
      return;
    }

    const currentIndex = origin ? api.getRowNode(origin.rowId)?.rowIndex : null;
    const rowIndex = currentIndex ?? Math.min(origin?.rowIndex ?? 0, rowCount - 1);
    api.ensureIndexVisible(rowIndex);
    api.ensureColumnVisible(columnId);
    api.setFocusedCell(rowIndex, columnId);
  }

  private activateObject(row: ObjectSignalRow): void {
    if (!this.independent()) this.navigationMode.set('row');

    const rowIndex = this.api?.getRowNode(row.id)?.rowIndex;
    if (this.navigationMode() === 'row' && rowIndex != null) this.focusSystemCell(rowIndex);
    this.setQuickView(this.independent() && this.quickViewObject()?.id === row.id ? null : row);
  }

  private quickViewRowIndex(): number | null | undefined {
    const activeId = this.quickViewObject()?.id;
    return activeId ? this.api?.getRowNode(activeId)?.rowIndex : null;
  }

  private focusQuickViewRow(): boolean {
    const rowIndex = this.quickViewRowIndex();
    if (rowIndex == null) return false;

    this.navigationMode.set('row');
    this.focusSystemCell(rowIndex);
    return true;
  }

  private focusSystemCell(index: number): void {
    const api = this.api;
    if (!api?.getDisplayedRowCount()) return;

    const rowIndex = Math.min(index, api.getDisplayedRowCount() - 1);
    api.ensureColumnVisible(OBJECT_COLUMN);
    api.setFocusedCell(rowIndex, OBJECT_COLUMN);
  }

  private setQuickView(row: ObjectSignalRow | null): void {
    const previous = this.quickViewObject();
    if (previous?.id === row?.id) return;

    this.quickViewObject.set(row);

    // Updating only the two rows refreshes the class rules without recreating the focused cell.
    for (const object of [previous, row]) {
      if (object) this.api?.getRowNode(object.id)?.updateData(object);
    }
  }
}
