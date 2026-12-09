import { afterEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ElementRef, signal } from '@angular/core';
import { findDemo } from '../demos.registry';
import { filterFromQuery, queryFromFilter, IncidentFilters } from './incident-filters';
import { AutoRefreshController } from './auto-refresh-controller';
import { IncidentServer } from './incident-server';
import { createIncident, DEFAULT_QUERY, IncidentQuery } from './incident-model';
import { GridAutoRefreshDemo } from './grid-auto-refresh.demo';
import { RowClickedEvent, SelectionChangedEvent, SortChangedEvent } from 'ag-grid-community';
import { IncidentIdCell } from './incident-grid-cells';

describe('new records notice dismissal focus', () => {
  let root: HTMLElement;
  afterEach(() => root?.remove());

  async function setup() {
    root = document.createElement('div');
    root.innerHTML = `
      <div class="topbar"><button data-control="refresh">Обновить</button></div>
      <input value="INC" aria-label="Поиск">
      <div class="notice"><button>Скрыть уведомление</button></div>
      <div role="columnheader" tabindex="0">ID</div>
    `;
    document.body.append(root);
    const initialRows = [createIncident(1, Date.now() - 1000)];
    const state = new AutoRefreshController({
      initialRows,
      catchUp() {},
      read: async () => [...initialRows, createIncident(2, Date.now())],
    });
    state.protect('Работа со списком');
    await state.poll();
    const notice = root.querySelector<HTMLElement>('.notice')!;
    const close = notice.querySelector('button')!;
    const input = root.querySelector('input')!;
    const header = root.querySelector<HTMLElement>('[role="columnheader"]')!;
    const demo = Object.assign(Object.create(GridAutoRefreshDemo.prototype), {
      state,
      host: new ElementRef(root),
      noticePanel: () => new ElementRef(notice),
      instantNoticeExit: signal(false),
      noticeActivation: 0,
      grid: () => ({
        isDestroyed: () => false,
        getAllDisplayedColumns: () => ['selection'],
        setFocusedHeader: () => header.focus(),
      }),
    }) as GridAutoRefreshDemo;
    return { demo, state, input, close, header };
  }

  it('continues into the grid when the close button is activated with a keyboard', async () => {
    const { demo, state, close, header } = await setup();
    close.focus();
    demo.dismissNewRecords(new MouseEvent('click', { detail: 0 }));
    expect(document.activeElement).toBe(header);
    expect(state.pendingNoticeVisible()).toBe(false);
  });

  it('preserves outside focus and the search selection on a pointer dismissal', async () => {
    const { demo, state, input } = await setup();
    input.focus();
    input.setSelectionRange(1, 3);
    demo.dismissNewRecords(new MouseEvent('click', { detail: 1 }));
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([1, 3]);
    expect(state.pendingNoticeVisible()).toBe(false);
  });

  it('uses the grid as a fallback when pointer dismissal would leave focus inside the hidden notice', async () => {
    const { demo, close, header } = await setup();
    close.focus();
    demo.dismissNewRecords(new MouseEvent('click', { detail: 1 }));
    expect(document.activeElement).toBe(header);
  });

  it('moves into the grid on keyboard activation even if the button did not receive DOM focus', async () => {
    const { demo, input, header } = await setup();
    input.focus();
    demo.dismissNewRecords(new MouseEvent('click', { detail: 0 }));
    expect(document.activeElement).toBe(header);
  });
});

describe('selection from Koobiq shortcuts', () => {
  it('saves the programmatic selection emitted by a shortcut', () => {
    const state = new AutoRefreshController(new IncidentServer());
    const demo = Object.assign(Object.create(GridAutoRefreshDemo.prototype), {
      state,
    }) as GridAutoRefreshDemo;
    const rows = state.visibleRows().slice(0, 2);
    demo.selectionChanged({
      source: 'api',
      api: { getSelectedRows: () => rows },
    } as unknown as SelectionChangedEvent);
    expect(state.selectedIds()).toEqual(rows.map((row) => row.id));
    expect(state.protectedMode()).toBe(true);
  });

  it('ignores selection events from applying the loaded data', () => {
    const state = new AutoRefreshController(new IncidentServer());
    const ids = [state.visibleRows()[0].id];
    state.setSelection(ids);
    const demo = Object.assign(Object.create(GridAutoRefreshDemo.prototype), {
      state,
    }) as GridAutoRefreshDemo;
    demo.selectionChanged({
      source: 'rowDataChanged',
      api: { getSelectedRows: () => [] },
    } as unknown as SelectionChangedEvent);
    expect(state.selectedIds()).toEqual(ids);
  });
});

describe('modified row clicks', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each(['ctrlKey', 'metaKey'])(
    'keeps %s+click available for selection without opening a card',
    (modifier) => {
      const state = new AutoRefreshController(new IncidentServer());
      const demo = Object.assign(Object.create(GridAutoRefreshDemo.prototype), {
        state,
      }) as GridAutoRefreshDemo;
      const data = state.visibleRows()[0];
      const event = new MouseEvent('click', { [modifier]: true });
      demo.rowClicked({ data, event } as unknown as RowClickedEvent);
      expect(state.card()).toBeNull();
    },
  );

  it.each(['ctrlKey', 'metaKey'])('does not open the ID link card on %s+click', (modifier) => {
    const state = new AutoRefreshController(new IncidentServer());
    const fixture = TestBed.createComponent(IncidentIdCell);
    const data = state.visibleRows()[0];
    fixture.componentInstance.agInit({ data, context: { controller: state } } as Parameters<
      IncidentIdCell['agInit']
    >[0]);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, [modifier]: true }));
    expect(state.card()).toBeNull();
    link.click();
    expect(state.card()?.id).toBe(data.id);
  });
});

describe('incident grid integration', () => {
  it('is available from the demo catalog', () => {
    expect(findDemo('grid-auto-refresh')).toBeDefined();
    expect(findDemo('grid-auto-refresh')!.loadComponent).toBeTypeOf('function');
  });
  it('round trips active filter values without losing sorting', () => {
    const query = {
      ...DEFAULT_QUERY,
      search: 'vpn',
      status: 'new' as const,
      severity: 2 as const,
      assignee: 'Анна Петрова',
      period: 'hour' as const,
    };
    expect(queryFromFilter(filterFromQuery(query), query.sort)).toEqual(query);
  });
  it('removing optional pipes removes their constraints', () => {
    const filter = filterFromQuery({ ...DEFAULT_QUERY, status: 'closed' });
    filter.pipes = filter.pipes.filter((pipe) => pipe.id !== 'status');
    expect(queryFromFilter(filter, DEFAULT_QUERY.sort).status).toBeNull();
  });
});

describe('filter request coordination', () => {
  function sortGrid(
    state: AutoRefreshController,
    filters: IncidentFilters,
    sort: IncidentQuery['sort'],
  ) {
    const demo = Object.assign(Object.create(GridAutoRefreshDemo.prototype), {
      state,
      incidentFilters: filters,
    }) as GridAutoRefreshDemo;
    demo.sortChanged({
      api: {
        getColumnState: () => [{ colId: sort.field, sort: sort.direction }],
        applyColumnState: vi.fn(),
      },
    } as unknown as SortChangedEvent);
  }

  it('keeps an in-flight search when the user sorts the grid', async () => {
    const rows = new IncidentServer().initialRows;
    let resolve!: (data: typeof rows) => void;
    const source = {
      initialRows: rows,
      catchUp() {},
      read: vi
        .fn()
        .mockImplementationOnce(() => new Promise((done) => (resolve = done)))
        .mockResolvedValue(rows),
    };
    const state = new AutoRefreshController(source);
    const filters = new IncidentFilters(state);
    const searching = filters.change(filterFromQuery({ ...DEFAULT_QUERY, search: 'vpn' }));
    const sort = { field: 'severity', direction: 'asc' } as const;
    sortGrid(state, filters, sort);
    resolve(rows);
    await searching;
    await vi.waitFor(() => {
      expect(state.busy()).toBe(false);
      expect(state.query()).toEqual({ ...DEFAULT_QUERY, search: 'vpn', sort });
      expect(queryFromFilter(filters.filter(), sort)).toEqual(state.query());
      expect(state.snapshot().every((row) => row.source.includes('vpn'))).toBe(true);
    });
  });

  it('keeps an in-flight sort when the user changes a filter', async () => {
    const rows = new IncidentServer().initialRows;
    let resolve!: (data: typeof rows) => void;
    const source = {
      initialRows: rows,
      catchUp() {},
      read: vi
        .fn()
        .mockImplementationOnce(() => new Promise((done) => (resolve = done)))
        .mockResolvedValue(rows),
    };
    const state = new AutoRefreshController(source);
    const filters = new IncidentFilters(state);
    const sort = { field: 'severity', direction: 'asc' } as const;
    sortGrid(state, filters, sort);
    const searching = filters.change(filterFromQuery({ ...DEFAULT_QUERY, search: 'vpn' }));
    resolve(rows);
    await searching;
    expect(state.query()).toEqual({ ...DEFAULT_QUERY, search: 'vpn', sort });
    expect(queryFromFilter(filters.filter(), sort)).toEqual(state.query());
  });

  it('clearing a search before its response prevents a stale grid beneath an empty field', async () => {
    const rows = new IncidentServer().initialRows;
    let resolve!: (data: readonly import('./incident-model').Incident[]) => void;
    const source = {
      initialRows: rows,
      catchUp() {},
      read: vi
        .fn()
        .mockImplementationOnce(() => new Promise((done) => (resolve = done)))
        .mockResolvedValue(rows),
    };
    const state = new AutoRefreshController(source);
    const filters = new IncidentFilters(state);
    const first = filters.change(filterFromQuery({ ...DEFAULT_QUERY, search: 'vpn' }));
    const second = filters.change(filterFromQuery(DEFAULT_QUERY));
    resolve(rows);
    await Promise.all([first, second]);
    expect(state.query().search).toBe('');
    expect(queryFromFilter(filters.filter(), DEFAULT_QUERY.sort).search).toBe('');
    expect(state.snapshot()).toHaveLength(300);
  });
  it('keeps a newly added empty pipe open without requesting unchanged data', async () => {
    const rows = new IncidentServer().initialRows;
    const source = { initialRows: rows, catchUp() {}, read: vi.fn().mockResolvedValue(rows) };
    const filters = new IncidentFilters(new AutoRefreshController(source));
    const next = filterFromQuery(DEFAULT_QUERY);
    next.pipes.push({
      id: 'status',
      name: 'Статус',
      type: 'select',
      value: null,
      removable: true,
      cleanable: true,
      disabled: false,
    });
    await filters.change(next);
    expect(filters.filter().pipes.some((pipe) => pipe.id === 'status')).toBe(true);
    expect(source.read).not.toHaveBeenCalled();
  });
});
