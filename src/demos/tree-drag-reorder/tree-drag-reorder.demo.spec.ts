import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { MotionService } from './engine/motion';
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

    it('renders the contents as a Markdown ordered list with links to the current page sections', async () => {
        const { root } = await render();
        const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.contents kbq-markdown ol > li > a'));
        const sections = ['compare-title', 'tree-examples-title', 'dnd-examples-title', 'reference-title'];
        expect(links.map((link) => link.hash)).toEqual(sections.map((id) => `#${id}`));
        expect(Array.from(root.querySelectorAll('article > h2.kbq-md-h2'), (heading) => heading.id)).toEqual(sections);
        for (const [index, link] of links.entries()) {
            expect(link.href.split('#')[0]).toBe(document.location.href.split('#')[0]);
            expect(root.querySelector(`#${sections[index]}`)?.textContent).toBe(link.textContent);
        }
    });

    it('keeps comparison labels out of the article outline and nests cursor variants under their example', async () => {
        const { root } = await render();
        expect(root.querySelectorAll('article > kbq-markdown h1')).toHaveLength(1);
        expect(root.querySelector('.compare :is(h1, h2, h3, h4, h5, h6)')).toBeNull();
        const headings = root.querySelectorAll('.card--cursors :is(h3, h4.kbq-md-h4)');
        expect(Array.from(headings, (heading) => heading.tagName)).toEqual(['H3', 'H4', 'H4']);
    });

    it('shortens CSS and Web Animations timings by 50 ms without going below zero', async () => {
        const { root } = await render();
        expect(root.style.getPropertyValue('--drag-duration-reduction')).toBe('50ms');
        root.style.setProperty('--kbq-duration-xs', '30ms');
        root.style.setProperty('--kbq-duration-s', '100ms');
        root.style.setProperty('--kbq-duration-l', '150ms');
        root.style.setProperty('--kbq-duration-xl', '200ms');

        expect(TestBed.inject(MotionService).tokens(root)).toMatchObject({
            durationXs: 0,
            durationS: 50,
            durationL: 100,
            durationXl: 150
        });
    });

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
        expect(scrollCard.querySelector('.example-viewer__example.kbq-native-scrollbar')).toBeNull();
        const collapsedCard = root.querySelector('section[aria-label="Другой родитель и свёрнутый узел"]')!;
        expect(collapsedCard.querySelectorAll('app-tree-list')).toHaveLength(2);
        expect(collapsedCard.querySelectorAll('.example-viewer__example.kbq-native-scrollbar')).toHaveLength(2);
        expect(collapsedCard.querySelectorAll('app-tree-list [data-row-id="2"][aria-expanded="false"]')).toHaveLength(2);
        expect(collapsedCard.querySelectorAll('app-tree-list.tree-host--live')).toHaveLength(1);
        expect(root.textContent).toContain('Индикатор вставки');
        expect(root.textContent).toContain('Живая перестановка');
        expect(root.textContent).toContain('Максимальная ширина превью');
        expect(root.textContent).toContain('Прокрутка при перемещении');
        expect(root.querySelectorAll('kbq-markdown').length).toBeGreaterThan(0);
        expect(root.textContent?.match(/Токены движения/g)).toHaveLength(1);
        const shortcuts = root.querySelector('#reference-title + kbq-markdown table:last-child');
        expect(shortcuts?.querySelector('th')?.textContent?.trim()).toBe('Клавиши');
        expect(shortcuts?.textContent).toContain('Отменяет перенос');
        const viewers = root.querySelectorAll('.compare, .card > .example-viewer');
        expect(viewers).toHaveLength(15);
        for (const viewer of viewers) {
            const paired = viewer.classList.contains('compare');
            const buttons = viewer.querySelectorAll<HTMLButtonElement>(':scope > .example-viewer__footer button[kbq-button]');
            expect(Array.from(buttons, (button) => button.textContent?.trim())).toEqual([
                paired ? 'Отмена' : 'Отменить', 'Сбросить'
            ]);
            expect(buttons[0].disabled).toBe(true);
            if (paired) {
                const labels = viewer.querySelectorAll('.panel > .comparison-label.kbq-caps-compact-strong');
                expect(Array.from(labels, (label) => label.textContent?.trim())).toEqual([
                    'Индикатор вставки', 'Живая перестановка'
                ]);
            }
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
        const examples = root.querySelector<HTMLElement>('#tree-examples-title + .examples')!;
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

    it('restores checkboxes in both multi-select trees on shared reset', async () => {
        const { root, fixture } = await render();
        const pair = root.querySelector('section[aria-label="Множественное перемещение"] .compare')!;
        const trees = pair.querySelectorAll('app-tree-list');
        const checkbox = (tree: Element, id: string) =>
            tree.querySelector<HTMLButtonElement>(`.tree-row[data-row-id="${id}"] .tree-row__checkbox`)!;

        for (const tree of trees) {
            expect(checkbox(tree, '1.2').getAttribute('aria-checked')).toBe('true');
            expect(checkbox(tree, '3').getAttribute('aria-checked')).toBe('true');
            expect(checkbox(tree, '4').getAttribute('aria-checked')).toBe('false');
            checkbox(tree, '4').click();
            fixture.detectChanges();
            expect(checkbox(tree, '4').getAttribute('aria-checked')).toBe('true');
        }

        const reset = pair.querySelectorAll<HTMLButtonElement>('.example-viewer__footer button')[1];
        reset.click();
        fixture.detectChanges();
        for (const tree of trees) {
            expect(checkbox(tree, '4').getAttribute('aria-checked')).toBe('false');
            expect(checkbox(tree, '1.2').getAttribute('aria-checked')).toBe('true');
        }
    });

    it('undoes moves across the two lists in reverse chronological order', async () => {
        const { root, fixture } = await render();
        const pair = root.querySelector('.card--cursors .compare')!;
        const [left, right] = Array.from(pair.querySelectorAll<HTMLElement>('app-tree-list'));
        const undo = pair.querySelector<HTMLButtonElement>('.example-viewer__footer button')!;
        const order = (tree: HTMLElement) => Array.from(
            tree.querySelectorAll<HTMLElement>('.tree-row'), (row) => row.dataset['rowId']
        );
        const moveToStart = (tree: HTMLElement) => {
            for (const element of tree.querySelectorAll<HTMLElement>('.tree__viewport, .tree__content')) {
                element.getBoundingClientRect = () => new DOMRect(100, 0, 320, 256);
            }
            const source = tree.querySelector<HTMLElement>('[data-row-id="2"]')!;
            const pointer = (type: string, y: number, target: EventTarget) => {
                target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: 200, clientY: y }));
                fixture.detectChanges();
            };
            pointer('pointerdown', 48, source);
            pointer('pointermove', 8, window);
            pointer('pointerup', 8, window);
        };

        const original = order(left);
        moveToStart(left);
        moveToStart(right);
        expect(order(left)[0]).toBe('2');
        expect(order(right)[0]).toBe('2');
        expect(undo.disabled).toBe(false);

        undo.click();
        fixture.detectChanges();
        expect(order(right)).toEqual(original);
        expect(order(left)[0]).toBe('2');
        undo.click();
        fixture.detectChanges();
        expect(order(left)).toEqual(original);
        expect(undo.disabled).toBe(true);
    });

    it.each(['pointerdown', 'Escape'])('keeps the photo selection on %s in another example', async (action) => {
        const { root, fixture } = await render();
        const row = root.querySelector<HTMLElement>('app-tree-list [data-row-id="1.2"]')!;
        row.focus();
        if (action === 'pointerdown') {
            row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
            window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
        } else {
            row.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
        }
        fixture.detectChanges();
        expect(root.querySelectorAll('app-photo-grid [aria-pressed="true"]')).toHaveLength(2);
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
