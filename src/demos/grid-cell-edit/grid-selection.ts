import { kbqAgGridSettingsMenuColumnsItem } from '@koobiq/ag-grid-angular-theme';
import {
  CellPosition,
  NavigateToNextCellParams,
  RowSelectionOptions,
  SelectionColumnDef,
} from 'ag-grid-community';

const HORIZONTAL_SCROLL_STEP = 80;

export const COLUMNS_SETTINGS_MENU_ITEMS = [kbqAgGridSettingsMenuColumnsItem()];

export const ROW_SELECTION: RowSelectionOptions = {
  mode: 'multiRow',
  selectAll: 'all',
  ctrlASelectsRows: true,
  headerCheckbox: true,
  checkboxes: true,
  enableClickSelection: false,
  hideDisabledCheckboxes: false,
};

export const SELECTION_COLUMN: SelectionColumnDef = {
  pinned: 'left',
  suppressMovable: true,
  resizable: false,
  width: 32,
  minWidth: 32,
  maxWidth: 32,
};

export function navigateRows<T>({
  key,
  api,
  previousCellPosition,
  nextCellPosition,
  event,
}: NavigateToNextCellParams<T>): CellPosition | null {
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    if (!event || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
    if (!(event.target instanceof Element)) return null;

    event.preventDefault();
    // AG Grid synchronizes the header and scrollbar with the center viewport.
    const viewport = event.target
      .closest('ag-grid-angular')
      ?.querySelector<HTMLElement>('.ag-center-cols-viewport');
    if (viewport) {
      viewport.scrollLeft += key === 'ArrowLeft' ? -HORIZONTAL_SCROLL_STEP : HORIZONTAL_SCROLL_STEP;
    }
    return null;
  }

  if (
    !nextCellPosition ||
    nextCellPosition.rowIndex < 0 ||
    nextCellPosition.rowIndex >= api.getDisplayedRowCount()
  ) {
    return null;
  }

  return { ...previousCellPosition, rowIndex: nextCellPosition.rowIndex };
}
