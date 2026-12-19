import { contentChild, DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import { Column } from 'ag-grid-community';

const MIN_SCROLLABLE_WIDTH = 50;

@Directive({
  selector: '[demoGridTabStop]',
  host: { tabindex: '0', '(focusin)': 'onFocusIn($event)' },
})
export class GridTabStop {
  readonly gridTab = output<KeyboardEvent>();
  readonly gridBodyFocus = output<boolean>();
  private readonly entry = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly grid = contentChild(AgGridAngular);
  private readonly end = contentChild<ElementRef<HTMLElement>>('gridTabEnd');

  constructor() {
    // AG Grid handles Tab before a bubbling listener can move focus out of the grid.
    this.entry.addEventListener('keydown', this.handleKeydown, true);
    inject(DestroyRef).onDestroy(() =>
      this.entry.removeEventListener('keydown', this.handleKeydown, true),
    );
  }

  protected onFocusIn(event: FocusEvent): void {
    if (event.relatedTarget instanceof Node && this.entry.contains(event.relatedTarget)) return;

    if (event.target === this.entry) {
      if (!this.focusHeader()) this.focusSettings();
    } else if (event.target === this.end()?.nativeElement) {
      if (!this.focusSettings() && !this.focusBody(true)) this.focusHeader();
    }
  }

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      !(target instanceof Element) ||
      target.closest('.kbq-settings-menu-panel')
    ) {
      return;
    }

    if (
      (event.altKey || event.shiftKey) &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
      target.matches('.ag-header-cell[col-id]')
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (event.altKey) this.resizeHeader(target, event);
      else this.moveHeader(target, event.key);
      return;
    }
    if (event.altKey) return;

    const trigger = this.settingsTrigger();
    const onSettings = trigger?.contains(target);
    if (
      !event.shiftKey &&
      event.key === 'ArrowRight' &&
      target.closest('.ag-header-cell.ag-column-last') &&
      trigger
    ) {
      event.preventDefault();
      event.stopPropagation();
      trigger.focus();
      return;
    }
    if (onSettings && event.key === 'ArrowLeft' && this.focusHeader(true)) {
      event.preventDefault();
      return;
    }
    if (event.key !== 'Tab' || target === this.entry || target === this.end()?.nativeElement)
      return;

    event.stopPropagation();
    if (onSettings) {
      if (event.shiftKey && (this.focusBody(true) || this.focusHeader())) event.preventDefault();
    } else if (target.closest('[role="columnheader"]')) {
      if (!event.shiftKey && (this.focusBody(false) || this.focusSettings(trigger))) {
        event.preventDefault();
      }
    } else {
      this.gridTab.emit(event);
      if (!event.defaultPrevented) {
        const focused = event.shiftKey ? this.focusHeader() : this.focusSettings(trigger);
        if (focused) event.preventDefault();
      }
    }

    // Start the browser's native traversal at the grid boundary to skip its internal controls.
    if (!event.defaultPrevented) {
      const boundary = event.shiftKey ? this.entry : this.end()?.nativeElement;
      boundary?.focus({ preventScroll: true });
    }
  };

  private focusBody(restore: boolean): boolean {
    const api = this.grid()?.api;
    if (!api?.getDisplayedRowCount() || !api.getAllDisplayedColumns().length) return false;

    this.gridBodyFocus.emit(restore);
    return true;
  }

  private focusSettings(trigger = this.settingsTrigger()): boolean {
    if (!trigger) return false;

    trigger.focus();
    return true;
  }

  private settingsTrigger(): HTMLButtonElement | null {
    return this.entry.querySelector<HTMLButtonElement>('.kbq-settings-menu-trigger');
  }

  private focusHeader(last = false): boolean {
    const api = this.grid()?.api;
    const column = api?.getAllDisplayedColumns().at(last ? -1 : 0);
    if (!api || !column) return false;

    api.ensureColumnVisible(column);
    api.setFocusedHeader(column);
    return true;
  }

  private moveHeader(header: Element, key: 'ArrowLeft' | 'ArrowRight'): void {
    const api = this.grid()?.api;
    const column = api?.getColumn(header.getAttribute('col-id') ?? '');
    if (!api || !column || isFixedColumn(column)) return;

    const forward = (key === 'ArrowRight') !== Boolean(api.getGridOption('enableRtl'));
    const neighbor = forward ? api.getDisplayedColAfter(column) : api.getDisplayedColBefore(column);
    if (!neighbor || neighbor.getPinned() !== column.getPinned() || isFixedColumn(neighbor)) {
      return;
    }

    // The move API uses the full column order, including hidden columns.
    const toIndex = api.getAllGridColumns().indexOf(neighbor);
    const gridElement = header.closest('ag-grid-angular');
    api.moveColumns([column], toIndex);
    api.ensureColumnVisible(column);
    const viewport = gridElement?.querySelector<HTMLElement>('.ag-center-cols-viewport');
    if (viewport && !column.getPinned()) {
      // AG Grid can still be listening to another scroll source after resizing a column.
      const scrollLeft = viewport.scrollLeft;
      gridElement
        ?.querySelectorAll<HTMLElement>('.ag-header-viewport, .ag-body-horizontal-scroll-viewport')
        .forEach((partner) => {
          if (partner.scrollLeft !== scrollLeft) partner.scrollLeft = scrollLeft;
        });
    }
    api.setFocusedHeader(column);
  }

  private resizeHeader(header: Element, event: KeyboardEvent): void {
    const api = this.grid()?.api;
    const column = api?.getColumn(header.getAttribute('col-id') ?? '');
    if (!api || !column?.isResizable()) return;

    const pinned = column.getPinned();
    const reversed = pinned ? pinned === 'right' : Boolean(api.getGridOption('enableRtl'));
    const grow = (event.key === 'ArrowRight') !== reversed;
    const step = event.shiftKey ? 20 : 2;
    const width = column.getActualWidth();
    let delta = grow ? step : -step;

    if (pinned && grow) {
      // Match AG Grid's minimum space for the scrollable columns.
      const { left, right } = api.getHorizontalPixelRange();
      delta = Math.min(delta, Math.max(0, right - left - MIN_SCROLLABLE_WIDTH));
    }

    const newWidth = Math.min(column.getMaxWidth(), Math.max(column.getMinWidth(), width + delta));
    if (newWidth !== width) {
      api.setColumnWidths([{ key: column, newWidth }], true, 'uiColumnResized');
      if (!pinned) {
        const { left, right } = api.getHorizontalPixelRange();
        // Auto scrolling aligns oversized columns to their start edge.
        if (column.getActualWidth() <= right - left) api.ensureColumnVisible(column);
      }
    }
  }
}

function isFixedColumn(column: Column): boolean {
  const { suppressMovable, lockPosition } = column.getColDef();
  return Boolean(suppressMovable || lockPosition);
}

export function isNavigationKey(key: string): boolean {
  return !['Alt', 'Control', 'Meta', 'Shift'].includes(key);
}
