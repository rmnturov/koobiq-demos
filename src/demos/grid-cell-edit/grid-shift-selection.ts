import { DestroyRef, Directive, ElementRef, inject, input, output, Signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { IRowNode } from 'ag-grid-community';

const SELECTION_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'] as const;
const BRUSH_KEYS = new Set<string>(SELECTION_KEYS);

export type GridSelectionKey = (typeof SELECTION_KEYS)[number];

export interface GridSelectionRow {
  id: string;
  selected: boolean;
}

export class GridShiftSelection {
  private gesture?: {
    anchorId: string;
    selected: boolean;
    originalStates: Map<string, boolean>;
  };

  reset(): void {
    this.gesture = undefined;
  }

  resetIfAnchorMissing(hasAnchor: (id: string) => boolean): void {
    if (this.gesture && !hasAnchor(this.gesture.anchorId)) this.reset();
  }

  move(
    rows: readonly GridSelectionRow[],
    focusedIndex: number,
    key: GridSelectionKey,
    pageSize: number,
  ): { rowIndex: number; updates: ReadonlyMap<string, boolean> } | undefined {
    const focusedRow = rows[focusedIndex];
    if (!focusedRow) return;

    let gesture = this.gesture;
    let anchorIndex = gesture ? rows.findIndex(({ id }) => id === gesture?.anchorId) : -1;
    if (!gesture || anchorIndex < 0) {
      anchorIndex = focusedIndex;
      gesture = {
        anchorId: focusedRow.id,
        selected: !focusedRow.selected,
        originalStates: new Map(),
      };
      this.gesture = gesture;
    }

    const step = {
      ArrowUp: -1,
      ArrowDown: 1,
      PageUp: -pageSize,
      PageDown: pageSize,
      Home: -rows.length,
      End: rows.length,
    }[key];
    const rowIndex = Math.max(0, Math.min(focusedIndex + step, rows.length - 1));
    const range = rows.slice(Math.min(anchorIndex, rowIndex), Math.max(anchorIndex, rowIndex) + 1);
    const updates = new Map<string, boolean>();
    const originalStates = new Map<string, boolean>();

    // Keep originals by ID so rows leaving the range can be restored after sort or filter changes.
    for (const { id, selected } of range) {
      originalStates.set(id, gesture.originalStates.get(id) ?? selected);
      if (selected !== gesture.selected) updates.set(id, gesture.selected);
    }
    for (const [id, selected] of gesture.originalStates) {
      if (!originalStates.has(id)) updates.set(id, selected);
    }
    gesture.originalStates = originalStates;

    return { rowIndex, updates };
  }
}

function isBrushKey(event: KeyboardEvent): event is KeyboardEvent & { key: GridSelectionKey } {
  return (
    event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && BRUSH_KEYS.has(event.key)
  );
}

@Directive({ selector: 'ag-grid-angular[demoGridShiftSelection]' })
export class GridShiftSelectionDirective {
  readonly enabled = input<boolean | Signal<boolean>>(true, { alias: 'demoGridShiftSelection' });
  readonly gridShiftSelection = output<void>();

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly grid = inject(AgGridAngular);
  private readonly selection = new GridShiftSelection();

  constructor() {
    const listeners = new AbortController();
    const { signal } = listeners;
    const document = this.element.ownerDocument;

    // Handle the shortcut before AG Grid navigates, including in its generated checkbox column.
    this.element.addEventListener('keydown', (event) => this.onKeydown(event), {
      capture: true,
      signal,
    });
    // A click can change the focused row or its checkbox while Shift is still held.
    this.element.addEventListener('pointerdown', () => this.selection.reset(), {
      capture: true,
      signal,
    });
    document.addEventListener(
      'keyup',
      (event) => {
        if (event.key === 'Shift' && !event.shiftKey) this.selection.reset();
      },
      { capture: true, signal },
    );
    document.defaultView?.addEventListener('blur', () => this.selection.reset(), { signal });
    inject(DestroyRef).onDestroy(() => listeners.abort());

    this.grid.modelUpdated.pipe(takeUntilDestroyed()).subscribe(({ api }) => {
      this.selection.resetIfAnchorMissing((id) => api.getRowNode(id)?.rowIndex != null);
    });
    this.grid.selectionChanged.pipe(takeUntilDestroyed()).subscribe(({ source }) => {
      if (source !== 'api' && source !== 'rowDataChanged') this.selection.reset();
    });
  }

  private onKeydown(event: KeyboardEvent): void {
    const setting = this.enabled();
    // Read the current mode even when the next key arrives before Angular renders the Tab change.
    const enabled = typeof setting === 'function' ? setting() : setting;
    if (!event.shiftKey || !enabled) this.selection.reset();
    if (event.defaultPrevented) return;
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      !event.altKey &&
      (event.code === 'KeyA' || event.key.toLowerCase() === 'a')
    ) {
      this.selectAllFromHeader(event);
      return;
    }
    if (!enabled || !isBrushKey(event)) return;

    const target = event.target;
    if (!(target instanceof Element) || !target.closest('[role="gridcell"]')) return;
    if (
      !target.closest('.ag-selection-checkbox') &&
      target.closest('input, textarea, select, [contenteditable], button, [role="combobox"]')
    ) {
      return;
    }

    const api = this.grid.api;
    const cell = api?.getFocusedCell();
    if (!cell || cell.rowPinned || api.getEditingCells().length) return;

    const rows: GridSelectionRow[] = [];
    const rowCount = api.getDisplayedRowCount();
    for (let index = 0; index < rowCount; index++) {
      const node = api.getDisplayedRowAtIndex(index);
      if (node?.id == null) return;
      rows.push({ id: node.id, selected: node.isSelected() === true });
    }

    const pageSize =
      event.key === 'PageUp' || event.key === 'PageDown'
        ? this.pageRowCount(api.getDisplayedRowAtIndex(cell.rowIndex)?.rowHeight ?? 0)
        : 1;
    const range = this.selection.move(rows, cell.rowIndex, event.key, pageSize);
    if (!range) return;

    event.preventDefault();
    event.stopPropagation();
    this.gridShiftSelection.emit();

    const select: IRowNode[] = [];
    const deselect: IRowNode[] = [];
    for (const [id, selected] of range.updates) {
      const node = api.getRowNode(id);
      if (node && node.isSelected() !== selected) (selected ? select : deselect).push(node);
    }
    if (select.length) api.setNodesSelected({ nodes: select, newValue: true });
    if (deselect.length) api.setNodesSelected({ nodes: deselect, newValue: false });

    api.ensureIndexVisible(range.rowIndex);
    api.setFocusedCell(range.rowIndex, cell.column);
    const focusedElement = this.element.ownerDocument.activeElement;
    // With autoHeight, the row can be in AG Grid's viewport but outside the page's scroll viewport.
    if (focusedElement && this.element.contains(focusedElement)) {
      focusedElement.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }

  private selectAllFromHeader(event: KeyboardEvent): void {
    // AG Grid handles this shortcut in the body. Extend it to this grid's headers.
    const target = event.target;
    if (
      !(target instanceof Element) ||
      target.closest('ag-grid-angular') !== this.element ||
      !target.closest('[role="columnheader"]') ||
      target.closest(
        'input:not([type="checkbox"]), textarea, select, [contenteditable], [role="combobox"]',
      )
    ) {
      return;
    }

    const api = this.grid.api;
    const rowSelection = api?.getGridOption('rowSelection');
    if (!rowSelection || typeof rowSelection === 'string' || rowSelection.mode !== 'multiRow')
      return;

    event.preventDefault();
    event.stopPropagation();
    api.selectAll(rowSelection.selectAll, 'keyboardSelectAll');
  }

  private pageRowCount(rowHeight: number): number {
    const viewport = this.element.querySelector<HTMLElement>('.ag-body-viewport');
    const window = this.element.ownerDocument.defaultView;
    if (!window || !viewport?.clientHeight || rowHeight <= 0) return 1;

    let height = Math.min(viewport.clientHeight, window.innerHeight);
    for (let parent = this.element.parentElement; parent; parent = parent.parentElement) {
      if (
        parent.clientHeight &&
        /^(auto|scroll|overlay)$/.test(window.getComputedStyle(parent).overflowY)
      ) {
        height = Math.min(height, parent.clientHeight);
      }
    }

    return Math.max(1, Math.floor(height / rowHeight));
  }
}
