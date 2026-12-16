import { TestBed } from '@angular/core/testing';
import { ListSelectionDemo } from './list-selection.demo';

describe('list selection demo', () => {
  async function render() {
    await TestBed.configureTestingModule({ imports: [ListSelectionDemo] }).compileComponents();
    const fixture = TestBed.createComponent(ListSelectionDemo);
    const sync = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await sync();
    const root = fixture.nativeElement as HTMLElement;
    const lists = Array.from(
      root.querySelectorAll<HTMLElement>('kbq-list-selection.smooth-selection'),
    );
    const rows = (list: HTMLElement) =>
      Array.from(list.querySelectorAll<HTMLElement>(':scope > kbq-list-option'));
    const selected = (list: HTMLElement) =>
      rows(list).flatMap((row, index) =>
        row.getAttribute('aria-selected') === 'true' ? [index] : [],
      );
    const counts = () =>
      Array.from(root.querySelectorAll('.count'), (count) =>
        count.textContent?.replace(/\s+/g, ' ').trim(),
      );
    return { lists, rows, selected, counts, sync };
  }

  it('renders independent selections and their counts', async () => {
    const { lists, selected, counts } = await render();
    expect(lists).toHaveLength(2);
    expect(lists.every((list) => list.matches('[aria-multiselectable="true"].ng-pristine'))).toBe(
      true,
    );
    for (const list of lists) {
      expect(
        document.getElementById(list.getAttribute('aria-labelledby')!)?.textContent,
      ).toBeTruthy();
    }
    expect(selected(lists[0])).toEqual([0, 1, 3, 4, 7]);
    expect(selected(lists[1])).toEqual([1, 2, 3]);
    expect(counts()).toEqual(['5 из 8', '3 из 5']);
  });

  it('toggles the connecting row by checkbox and by row', async () => {
    const { lists, rows, selected, counts, sync } = await render();
    rows(lists[0])[2].querySelector<HTMLElement>('kbq-pseudo-checkbox')!.click();
    await sync();
    expect(lists[0].classList).not.toContain('ng-pristine');
    expect(selected(lists[0])).toEqual([0, 1, 2, 3, 4, 7]);
    expect(counts()).toEqual(['6 из 8', '3 из 5']);
    expect(selected(lists[1])).toEqual([1, 2, 3]);

    rows(lists[0])[2].click();
    await sync();
    expect(selected(lists[0])).toEqual([0, 1, 3, 4, 7]);
    expect(counts()).toEqual(['5 из 8', '3 из 5']);
  });

  it('clears the second selection without changing the first', async () => {
    const { lists, rows, selected, counts, sync } = await render();
    for (const index of [2, 1, 3]) {
      rows(lists[1])[index].click();
      await sync();
    }
    expect(selected(lists[1])).toEqual([]);
    expect(selected(lists[0])).toEqual([0, 1, 3, 4, 7]);
    expect(counts()).toEqual(['5 из 8', '0 из 5']);
  });
});
