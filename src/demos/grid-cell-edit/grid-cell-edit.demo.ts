import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { KbqAgGridThemeModule } from '@koobiq/ag-grid-angular-theme';
import { KbqCheckboxModule } from '@koobiq/components/checkbox';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { AgGridAngular } from 'ag-grid-angular';
import {
  AllCommunityModule,
  CellFocusedEvent,
  ColDef,
  GetRowIdParams,
  GridApi,
  GridReadyEvent,
  ModuleRegistry,
} from 'ag-grid-community';
import { DemoGridCellRenderer } from './grid-cell-renderers';
import { GRID_DESCRIPTIONS } from './grid-cell-edit.content';
import {
  ALERT_ROWS,
  AlertRow,
  CREATED_AT_FORMATTER,
  INCIDENT_ROWS,
  IncidentRow,
  OPERATORS,
} from './grid-cell-edit.data';
import {
  COLUMNS_SETTINGS_MENU_ITEMS,
  navigateRows,
  ROW_SELECTION,
  SELECTION_COLUMN,
} from './grid-selection';
import { GridShiftSelectionDirective } from './grid-shift-selection';
import { GridTabStop, isNavigationKey } from './grid-tab-stop';
import { ObjectSignalsGrid } from './object-signals-grid';

ModuleRegistry.registerModules([AllCommunityModule]);

@Component({
  selector: 'demo-grid-cell-edit',
  imports: [
    AgGridAngular,
    GridShiftSelectionDirective,
    GridTabStop,
    KbqAgGridThemeModule,
    KbqCheckboxModule,
    KbqMarkdown,
    ObjectSignalsGrid,
  ],
  templateUrl: './grid-cell-edit.demo.html',
  styleUrl: './grid-cell-edit.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridCellEditDemo {
  private readonly destroyRef = inject(DestroyRef);
  protected readonly descriptions = GRID_DESCRIPTIONS;
  protected readonly incidentGridLabel = 'Инциденты безопасности';
  protected readonly alertGridLabel = 'Сигналы безопасности с выбором строк';
  protected readonly showEditIndicator = signal(true);
  protected readonly alertNavigationInput = signal<'keyboard' | 'pointer'>('keyboard');
  protected readonly incidentRows = INCIDENT_ROWS.map((row) => ({ ...row }));
  protected readonly alertRows = ALERT_ROWS;
  protected readonly rowSelection = ROW_SELECTION;
  protected readonly selectionColumnDef = SELECTION_COLUMN;
  protected readonly columnsSettingsMenuItems = COLUMNS_SETTINGS_MENU_ITEMS;
  protected readonly getIncidentRowId = ({ data }: GetRowIdParams<IncidentRow>): string => data.id;
  protected readonly getAlertRowId = ({ data }: GetRowIdParams<AlertRow>): string => data.system;
  protected readonly navigateAlertByRow = navigateRows<AlertRow>;
  private readonly lastBodyFocus = new WeakMap<GridApi, { rowId: string; columnId: string }>();

  protected readonly incidentDefaultColDef: ColDef<IncidentRow> = {
    sortable: true,
    resizable: true,
    flex: 1,
    cellRenderer: DemoGridCellRenderer,
  };

  protected readonly incidentColumnDefs: ColDef<IncidentRow>[] = [
    {
      field: 'title',
      headerName: 'Инцидент',
      suppressMovable: true,
      editable: true,
      cellClass: 'demo-editable-cell',
      minWidth: 150,
      flex: 1.1,
    },
    {
      field: 'description',
      headerName: 'Описание',
      editable: true,
      cellClass: 'demo-editable-cell',
      minWidth: 270,
      flex: 2,
    },
    {
      field: 'assignee',
      headerName: 'Ответственный оператор',
      editable: true,
      cellClass: 'demo-editable-cell',
      cellEditor: 'agSelectCellEditor',
      cellEditorParams: { values: OPERATORS },
      minWidth: 170,
      flex: 1.2,
    },
    {
      field: 'createdAt',
      headerName: 'Дата создания',
      editable: false,
      valueFormatter: ({ value }) =>
        value ? CREATED_AT_FORMATTER.format(new Date(`${value}T00:00:00Z`)) : '',
      comparator: (valueA, valueB) => (valueA ?? '').localeCompare(valueB ?? ''),
      minWidth: 140,
      flex: 1,
    },
  ];

  protected readonly alertDefaultColDef: ColDef<AlertRow> = {
    sortable: false,
    resizable: true,
    flex: 1,
  };

  protected readonly alertColumnDefs: ColDef<AlertRow>[] = [
    { field: 'system', headerName: 'Система / объект', minWidth: 160, flex: 1.1 },
    { field: 'event', headerName: 'Событие безопасности', minWidth: 240, flex: 1.7 },
    { field: 'severity', headerName: 'Уровень опасности', minWidth: 140, flex: 0.9 },
    { field: 'status', headerName: 'Статус', minWidth: 130, flex: 1 },
  ];

  protected onIncidentGridReady({ api }: GridReadyEvent<IncidentRow>, entry: HTMLElement): void {
    api.setGridAriaProperty('label', this.incidentGridLabel);

    const cancelOpenSelect = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !this.openIncidentSelect(event.target)) return;

      // The picker would otherwise consume Escape before the grid can cancel editing.
      event.stopPropagation();
      this.finishIncidentEdit(event, api);
    };
    entry.addEventListener('keydown', cancelOpenSelect, true);
    this.destroyRef.onDestroy(() => entry.removeEventListener('keydown', cancelOpenSelect, true));
  }

  protected focusIncidentBody(
    api: GridApi<IncidentRow>,
    restore: boolean,
    entry: HTMLElement,
  ): void {
    this.focusBody(api, restore);

    const cell = entry.ownerDocument.activeElement;
    if (restore && cell?.matches('[role="gridcell"]') && entry.contains(cell)) {
      cell.querySelector<HTMLElement>('.demo-cell__link')?.focus();
    }
  }

  protected onIncidentTab(event: KeyboardEvent, api: GridApi<IncidentRow>): void {
    if (api?.getEditingCells().length) {
      this.finishIncidentEdit(event, api);
      return;
    }

    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const cell = api?.getFocusedCell();
    if (cell && !event.shiftKey) this.rememberBodyFocus({ api, ...cell });

    if (!event.shiftKey && target.matches('[role="gridcell"]')) {
      const link = target.querySelector<HTMLElement>('.demo-cell__link');
      if (link) {
        event.preventDefault();
        link.focus();
      }
    } else if (event.shiftKey && target.matches('.demo-cell__link')) {
      event.preventDefault();
      target.closest<HTMLElement>('[role="gridcell"]')?.focus();
    }
  }

  protected onAlertGridEntry(api: GridApi<AlertRow>, restore = false): void {
    this.alertNavigationInput.set('keyboard');
    this.focusBody(api, restore);
  }

  protected onAlertGridKeydown(event: KeyboardEvent): void {
    if (isNavigationKey(event.key)) this.alertNavigationInput.set('keyboard');
  }

  protected rememberBodyFocus<T>({
    api,
    rowIndex,
    column,
  }: Pick<CellFocusedEvent<T>, 'api' | 'rowIndex' | 'column'>): void {
    if (rowIndex == null || !column) return;

    const rowId = api.getDisplayedRowAtIndex(rowIndex)?.id;
    if (rowId != null) {
      const columnId = typeof column === 'string' ? column : column.getColId();
      this.lastBodyFocus.set(api, { rowId, columnId });
    }
  }

  protected focusBody<T>(api: GridApi<T>, restore: boolean): void {
    if (!api?.getDisplayedRowCount()) return;

    const previous = restore ? this.lastBodyFocus.get(api) : undefined;
    const columns = api.getAllDisplayedColumns();
    const column =
      (previous && columns.find((item) => item.getColId() === previous.columnId)) || columns[0];
    if (!column) return;

    const rowIndex = previous ? api.getRowNode(previous.rowId)?.rowIndex : null;
    if (rowIndex != null) api.ensureIndexVisible(rowIndex);
    api.ensureColumnVisible(column);
    api.setFocusedCell(rowIndex ?? 0, column);
  }

  private finishIncidentEdit(event: KeyboardEvent, api: GridApi<IncidentRow>): void {
    const cell = api.getFocusedCell();
    const cancel = event.key === 'Escape';

    event.preventDefault();
    if (!cancel) {
      // Let the picker accept its highlighted option before the edit ends.
      this.openIncidentSelect(event.target)?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }),
      );
    }
    if (api.getEditingCells().length) api.stopEditing(cancel);
    if (cell) api.setFocusedCell(cell.rowIndex, cell.column, cell.rowPinned);
  }

  private openIncidentSelect(target: EventTarget | null): HTMLElement | null {
    return target instanceof HTMLElement
      ? target.closest<HTMLElement>('[col-id="assignee"] [role="combobox"][aria-expanded="true"]')
      : null;
  }
}
