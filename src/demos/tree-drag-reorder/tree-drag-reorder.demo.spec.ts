import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TreeList } from './engine/tree-list';
import { TreeDragReorderDemo } from './tree-drag-reorder.demo';

describe('tree drag reorder demo', () => {
    async function render() {
        await TestBed.configureTestingModule({ imports: [TreeDragReorderDemo] }).compileComponents();
        const fixture = TestBed.createComponent(TreeDragReorderDemo);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        return { fixture, root };
    }

    it('renders the comparison, tree scenarios and Figma examples', async () => {
        const { root } = await render();
        expect(root.querySelectorAll('app-tree-list')).toHaveLength(20);
        expect(root.querySelectorAll('.card--cursors app-tree-list')).toHaveLength(4);
        expect(root.querySelectorAll('.card--cursors app-tree-list.tree-host--live')).toHaveLength(2);
        expect(root.querySelectorAll('app-dock')).toHaveLength(3);
        expect(root.querySelectorAll('app-photo-grid .photo-tile')).toHaveLength(5);
        expect(root.querySelectorAll('.compare > .panel')).toHaveLength(18);
        const scrollCard = root.querySelector('section[aria-label="Прокрутка при перемещении"]')!;
        expect(scrollCard.querySelectorAll('kbq-scrollbar.scroll-example')).toHaveLength(2);
        const collapsedCard = root.querySelector('section[aria-label="Другой родитель и свёрнутый узел"]')!;
        expect(collapsedCard.querySelectorAll('app-tree-list')).toHaveLength(2);
        expect(collapsedCard.querySelectorAll('app-tree-list [data-row-id="2"][aria-expanded="false"]')).toHaveLength(2);
        expect(collapsedCard.querySelectorAll('app-tree-list.tree-host--live')).toHaveLength(1);
        expect(root.textContent).toContain('Индикатор вставки');
        expect(root.textContent).toContain('Живая перестановка');
        expect(root.textContent).toContain('Превью не шире 480 px');
        expect(root.textContent).toContain('Прокрутка при перемещении');
        expect(root.querySelectorAll('kbq-markdown').length).toBeGreaterThan(0);
        expect(root.textContent?.match(/Токены движения/g)).toHaveLength(1);
        const viewers = root.querySelectorAll('.example-viewer');
        expect(viewers).toHaveLength(24);
        for (const viewer of viewers) {
            const buttons = viewer.querySelectorAll<HTMLButtonElement>('.example-viewer__footer button[kbq-button]');
            expect(Array.from(buttons, (button) => button.textContent?.trim())).toEqual(['Отменить', 'Сбросить']);
            expect(buttons[0].disabled).toBe(true);
        }
    });

    it('compares indicator and live previews in both cursor scenarios with the same people', async () => {
        const { root } = await render();
        const examples = Array.from(root.querySelectorAll('.card--cursors app-tree-list'));
        expect(examples.map((example) => [
            example.classList.contains('tree-host--live'),
            !!example.querySelector('[data-drag-handle]')
        ])).toEqual([[false, false], [true, false], [false, true], [true, true]]);
        const names = (example: Element) => Array.from(
            example.querySelectorAll('.tree-row__label'),
            (row) => row.textContent?.trim()
        );
        expect(names(examples[0])).toContain('Dexter Morgan');
        for (const example of examples.slice(1)) expect(names(example)).toEqual(names(examples[0]));
    });

    it('renders the tree scenario examples in one column', async () => {
        const { root } = await render();
        const section = root.querySelector('section[aria-labelledby="tree-examples-title"]')!;
        const examples = section.querySelector<HTMLElement>('.examples')!;
        expect(getComputedStyle(examples).gridTemplateColumns).toBe('minmax(0, 1fr)');
    });

    it('switches drop-zone highlighting for trees with insertion indicators', async () => {
        const { root, fixture } = await render();
        const toggle = root.querySelector<HTMLInputElement>('kbq-toggle input')!;
        const trees: TreeList[] = fixture.debugElement.queryAll(By.directive(TreeList)).map((tree) => tree.componentInstance);
        const highlightedTrees = () => trees.filter((tree) => tree.highlightDropZones());

        expect(highlightedTrees()).toHaveLength(0);
        toggle.click();
        fixture.detectChanges();
        expect(highlightedTrees()).toEqual(trees.filter((tree) => tree.mode() === 'indicator' && tree.showDisclosure()));
        toggle.click();
        fixture.detectChanges();
        expect(highlightedTrees()).toHaveLength(0);
    });

    it('renders the Figma tree structure inside the comparison', async () => {
        const { root } = await render();
        const firstTree = root.querySelector('app-tree-list')!;
        const rows = Array.from(firstTree.querySelectorAll<HTMLElement>('.tree-row'));
        expect(rows.map((row) => row.dataset['rowId'])).toEqual([
            '1',
            '1.1',
            '1.1.1',
            '1.1.2',
            '1.1.3',
            '1.2',
            '2',
            '2.1',
            '2.1.1',
            '2.1.2'
        ]);
        expect(rows[0].getAttribute('aria-level')).toBe('1');
        expect(rows[2].getAttribute('aria-level')).toBe('3');
    });

    it('collapses and expands a node by its disclosure button', async () => {
        const { root, fixture } = await render();
        const firstTree = root.querySelector('app-tree-list')!;
        const toggle = firstTree.querySelector<HTMLButtonElement>('.tree-row[data-row-id="2"] .tree-row__toggle')!;
        expect(firstTree.querySelector('.tree-row[data-row-id="2.1"]')).not.toBeNull();
        toggle.click();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(firstTree.querySelector('.tree-row[data-row-id="2.1"]')).toBeNull();
        toggle.click();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(firstTree.querySelector('.tree-row[data-row-id="2.1"]')).not.toBeNull();
    });

    it('toggles checkboxes in the multi-select example and restores them on reset', async () => {
        const { root, fixture } = await render();
        const multi = root.querySelector('section[aria-label="Множественное перемещение"] app-tree-list')!;
        const checkbox = (id: string) =>
            multi.querySelector<HTMLButtonElement>(`.tree-row[data-row-id="${id}"] .tree-row__checkbox`)!;

        expect(checkbox('1.2').getAttribute('aria-checked')).toBe('true');
        expect(checkbox('3').getAttribute('aria-checked')).toBe('true');
        expect(checkbox('4').getAttribute('aria-checked')).toBe('false');

        checkbox('4').click();
        fixture.detectChanges();
        expect(checkbox('4').getAttribute('aria-checked')).toBe('true');

        const reset = multi.closest('.example-viewer')!.querySelectorAll<HTMLButtonElement>('[kbq-button]')[1];
        reset.click();
        fixture.detectChanges();
        expect(checkbox('4').getAttribute('aria-checked')).toBe('false');
        expect(checkbox('1.2').getAttribute('aria-checked')).toBe('true');
    });

    it('selects a row by click and keeps the selection while interacting', async () => {
        const { root, fixture } = await render();
        const firstTree = root.querySelector('app-tree-list')!;
        const row = firstTree.querySelector<HTMLElement>('.tree-row[data-row-id="1.2"]')!;
        row.click();
        fixture.detectChanges();
        expect(row.classList).toContain('tree-row--selected');
    });
});
