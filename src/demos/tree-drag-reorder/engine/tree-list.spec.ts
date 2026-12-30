import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type TreeNode, figmaTree } from '../models/tree-model';
import { MotionService } from './motion';
import { TreeList } from './tree-list';

describe('TreeList interactions', () => {
    afterEach(() => vi.useRealTimers());

    function render(
        mode: 'indicator' | 'live' = 'indicator',
        collapsed = false,
        motion: {
            reduced: boolean;
            tokens: () => Record<string, unknown>;
            fly?: () => Promise<void>;
        } = { reduced: true, tokens: () => ({ reduced: true }) }
    ) {
        const nodes = figmaTree();
        if (collapsed) nodes[1].collapsed = true;
        TestBed.configureTestingModule({
            providers: [{ provide: MotionService, useValue: motion }]
        });
        const fixture = TestBed.createComponent(TreeList);
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('mode', mode);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const viewport = host.querySelector<HTMLElement>('.tree__viewport')!;
        const content = host.querySelector<HTMLElement>('.tree__content')!;
        viewport.getBoundingClientRect = () => new DOMRect(100, 0, 320, parseFloat(content.style.height));
        content.getBoundingClientRect = () =>
            new DOMRect(100, -viewport.scrollTop, 320, parseFloat(content.style.height));
        const row = (id: string) => host.querySelector<HTMLElement>(`[data-row-id="${id}"]`)!;
        const pointer = (type: string, y: number, x = 200, target: EventTarget = window) => {
            target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: y }));
            fixture.detectChanges();
        };
        const touch = (target: EventTarget, type: string, y: number) => {
            const point = { identifier: 2, clientX: 200, clientY: y } as Touch;
            const event = new TouchEvent(type, {
                bubbles: true,
                cancelable: true,
                touches: type === 'touchcancel' || type === 'touchend' ? [] : [point],
                changedTouches: [point]
            });
            target.dispatchEvent(event);
            fixture.detectChanges();
            return event;
        };
        return { fixture, host, viewport, content, row, pointer, touch, tree: fixture.componentInstance, nodes };
    }

    it.each(['indicator', 'live'] as const)('rejects horizontal exits in %s mode', (mode) => {
        const { host, row, pointer, tree, nodes } = render(mode);
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 8);
        const dragCursor = () => host.querySelector<HTMLElement>('.drag-surface')?.style.cursor;
        expect(dragCursor()).toBe('grabbing');
        pointer('pointermove', 8, 450);
        expect(dragCursor()).toBe('no-drop');
        expect(host.querySelector('.tree-indicator')).toBeNull();
        pointer('pointermove', 8);
        expect(dragCursor()).toBe('grabbing');
        pointer('pointerup', 8, 450);
        expect(dragCursor()).toBeUndefined();
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it.each(['indicator', 'live'] as const)('checks the release coordinates in %s mode', (mode) => {
        const { row, pointer, tree, nodes } = render(mode);
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 8);
        pointer('pointerup', 8, 450);
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it.each(['indicator', 'live'] as const)('rejects drops in the external scroll gutter in %s mode', (mode) => {
        const { fixture, host, row, pointer, tree, nodes } = render(mode);
        const external = document.createElement('div');
        external.getBoundingClientRect = () => new DOMRect(50, 0, 420, 256);
        fixture.componentRef.setInput('scrollContainer', external);
        fixture.detectChanges();

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 8, 75);
        expect(host.querySelector<HTMLElement>('.drag-surface')?.style.cursor).toBe('no-drop');
        pointer('pointerup', 8, 75);
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it.each(['indicator', 'live'] as const)('rejects a drop behind the page header in %s mode', (mode) => {
        const { host, row, pointer, tree, nodes } = render(mode);
        host.style.overflowY = 'auto';
        host.getBoundingClientRect = () => new DOMRect(100, 48, 320, 272);

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 70);
        expect(host.querySelector<HTMLElement>('.drag-surface')?.style.cursor).toBe('grabbing');
        pointer('pointermove', 8);
        expect(host.querySelector<HTMLElement>('.drag-surface')?.style.cursor).toBe('no-drop');
        expect(host.querySelector('.tree-indicator')).toBeNull();
        pointer('pointerup', 8);
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it.each(['indicator', 'live'] as const)('retargets a stationary pointer on page scroll in %s mode', (mode) => {
        const { fixture, host, viewport, content, row, pointer, tree } = render(mode);
        const nodes = Array.from({ length: 6 }, (_, index) => ({ id: String(index + 1), label: 'Item', children: [] }));
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('showDisclosure', false);
        fixture.detectChanges();
        host.style.overflowY = 'auto';
        host.getBoundingClientRect = () => new DOMRect(100, 0, 320, 160);
        viewport.getBoundingClientRect = content.getBoundingClientRect = () => new DOMRect(100, -host.scrollTop, 320, 192);
        const indicator = () => host.querySelector<HTMLElement>('.tree-indicator')?.style.transform;

        pointer('pointerdown', 144, 200, row('5'));
        pointer('pointermove', 40);
        if (mode === 'indicator') expect(indicator()).toBe('translateY(31px)');
        else expect(row('5').style.transform).toBe('translateY(32px)');

        host.scrollTop = 32;
        host.dispatchEvent(new Event('scroll'));
        fixture.detectChanges();
        if (mode === 'indicator') expect(indicator()).toBe('translateY(63px)');
        else expect(row('5').style.transform).toBe('translateY(64px)');
        pointer('pointerup', 40);
        expect(tree.currentTree().map((node) => node.id)).toEqual(['1', '2', '5', '3', '4', '6']);
    });

    it.each([30, 34])('keeps the first-child insertion at the same gap when released at y=%s', (releaseY) => {
        const { host, row, pointer, tree } = render();
        pointer('pointerdown', 80, 200, row('1.1.1'));

        for (const y of [30, 32, 34, 30]) {
            pointer('pointermove', y);
            expect(host.querySelector<HTMLElement>('.tree-indicator')?.style.transform).toBe('translateY(31px)');
        }

        pointer('pointerup', releaseY);
        expect(tree.currentTree()[0].children.map((node) => node.id)).toEqual(['1.1.1', '1.1', '1.2']);
    });

    it.each([
        { id: '6', start: 176, sameGaps: [156], movedGap: 124 },
        { id: '3', start: 80, sameGaps: [60, 98], movedGap: 124 }
    ])('hides the indicator at gaps that leave flat row $id in place', ({ id, start, sameGaps, movedGap }) => {
        const { fixture, host, row, pointer, tree } = render();
        const nodes = Array.from({ length: 6 }, (_, index) => ({ id: String(index + 1), label: 'Item', children: [] }));
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('showDisclosure', false);
        fixture.detectChanges();

        pointer('pointerdown', start, 200, row(id));
        pointer('pointermove', movedGap);
        expect(host.querySelector('.tree-indicator')).not.toBeNull();
        for (const gap of sameGaps) {
            pointer('pointermove', gap);
            expect(host.querySelector('.tree-indicator')).toBeNull();
            expect(host.querySelector<HTMLElement>('.drag-surface')?.style.cursor).toBe('grabbing');
        }
        pointer('pointerup', sameGaps[0]);
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it.each([true, false])('shows a group insertion only when it changes the order (contiguous=%s)', (contiguous) => {
        const { fixture, host, row, pointer } = render();
        const ids = ['1', '2', '3', '4'];
        const selected = ['2', contiguous ? '3' : '4'];
        fixture.componentRef.setInput('nodes', ids.map((id) => ({
            id, label: id, children: [], checked: selected.includes(id)
        })));
        fixture.componentRef.setInput('showDisclosure', false);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();

        pointer('pointerdown', 48, 200, row('2'));
        pointer('pointermove', 28);
        expect(!!host.querySelector('.tree-indicator')).toBe(!contiguous);
        pointer('pointercancel', 28);
    });

    it('outlines the visible subtree and uses the insertion line at its upper edge', () => {
        const { fixture, host, row, pointer } = render();
        fixture.componentRef.setInput('highlightDropZones', true);
        fixture.detectChanges();

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 48);
        const frame = host.querySelector<HTMLElement>('.tree-drop-subtree')!;
        expect([frame.style.top, frame.style.left, frame.style.height]).toEqual(['32px', '12px', '128px']);
        expect(host.querySelector('.tree-row--inside, .tree-indicator')).toBeNull();

        pointer('pointermove', 30);
        expect(host.querySelector('.tree-drop-subtree')).toBeNull();
        expect(host.querySelector<HTMLElement>('.tree-indicator--with-dot')?.style.transform).toBe('translateY(31px)');

        pointer('pointercancel', 30);
        expect(host.querySelector('.tree-drop-subtree, .tree-indicator')).toBeNull();
    });

    it('grows the drop outline when a collapsed subtree opens', () => {
        vi.useFakeTimers();
        const { fixture, host, row, pointer } = render('indicator', true);
        fixture.componentRef.setInput('highlightDropZones', true);
        fixture.detectChanges();

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 208);
        expect(host.querySelector<HTMLElement>('.tree-drop-subtree--expanding')?.style.height).toBe('32px');

        vi.advanceTimersByTime(500);
        fixture.detectChanges();
        expect(host.querySelector<HTMLElement>('.tree-drop-subtree')?.style.height).toBe('128px');
        expect(host.querySelector('.tree-drop-subtree--expanding')).toBeNull();
        pointer('pointercancel', 208);
    });

    it('keeps the live row in its slot when the grip is below the center', () => {
        const { row, pointer, tree, nodes, host } = render('live');
        pointer('pointerdown', 90, 200, row('1.1.1'));
        pointer('pointermove', 95);
        expect(host.querySelector<HTMLElement>('.drag-ghost')!.style.width).toBe('294px');
        pointer('pointerup', 95);
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it.each(['pointerup', 'pointercancel'])('previews a new parent and restores its disclosure state on %s', (endEvent) => {
        const { host, row, pointer, tree } = render('live');
        const recipient = row('2.1.2');
        const toggle = recipient.querySelector<HTMLButtonElement>('.tree-row__toggle')!;
        expect(toggle.classList).toContain('tree-row__toggle--hidden');
        expect(host.classList).toContain('tree-host--row-pointer');

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 304, 224);
        expect(toggle.classList).toContain('tree-row__toggle--preview');
        expect(toggle.classList).not.toContain('tree-row__toggle--hidden');
        expect(toggle.disabled).toBe(true);
        expect(host.querySelector<HTMLElement>('.drag-surface')?.style.cursor).toBe('grabbing');
        expect(row('2.1').querySelector<HTMLButtonElement>('.tree-row__toggle')!.disabled).toBe(false);

        pointer('pointermove', 304, 200);
        expect(toggle.classList).toContain('tree-row__toggle--hidden');
        pointer('pointermove', 304, 224);
        expect(toggle.classList).toContain('tree-row__toggle--preview');
        pointer(endEvent, 304, 224);

        const cancelled = endEvent === 'pointercancel';
        expect(toggle.classList.contains('tree-row__toggle--hidden')).toBe(cancelled);
        expect(toggle.classList).not.toContain('tree-row__toggle--preview');
        expect(toggle.disabled).toBe(cancelled);
        expect(tree.canUndo()).toBe(!cancelled);
        expect(host.querySelector('.drag-surface')).toBeNull();
    });

    it('restores a branch opened during a live drag when the row returns to its original position', () => {
        const { host, row, pointer, tree, nodes } = render('live', true);
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 208);
        expect(row('2').getAttribute('aria-expanded')).toBe('true');

        pointer('pointermove', 176);
        pointer('pointerup', 176);
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
        expect(host.querySelector('[aria-live]')?.textContent?.trim()).toBe('Порядок не изменился');
    });

    it('targets newly visible descendants after expanding a branch in live mode', () => {
        const { row, pointer, tree, nodes } = render('live', true);
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 208);
        expect(row('2.1.2')).not.toBeNull();
        pointer('pointermove', 304, 212);
        pointer('pointerup', 304, 212);
        expect(tree.currentTree()[1].children[0].children.map((node) => node.id)).toEqual(['2.1.1', '2.1.2', '1.2']);
        tree.undo();
        expect(tree.currentTree()).toEqual(nodes);
    });

    it('preserves disclosure changed manually after the move when undoing it', () => {
        const { row, pointer, tree, nodes, fixture } = render('live');
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 32);
        pointer('pointerup', 32);
        expect(tree.canUndo()).toBe(true);

        row('2').querySelector<HTMLButtonElement>('.tree-row__toggle')!.click();
        fixture.detectChanges();
        expect(row('2').getAttribute('aria-expanded')).toBe('false');

        tree.undo();
        expect(tree.currentTree()).toEqual([nodes[0], { ...nodes[1], collapsed: true }, ...nodes.slice(2)]);
    });

    it('restores a branch opened by live nesting on Escape', () => {
        const { row, pointer, fixture, tree, nodes } = render('live', true);
        expect(row('2').getAttribute('aria-expanded')).toBe('false');

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 220, 212);
        expect(row('2').getAttribute('aria-expanded')).toBe('true');
        expect(tree.currentTree()[1].children.map((node) => node.id)).toEqual(['1.2', '2.1']);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        fixture.detectChanges();
        expect(row('2').getAttribute('aria-expanded')).toBe('false');
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it('prevents a live drop into a blocked parent and restores the original order', () => {
        const { fixture, host, row, pointer, tree, nodes } = render('live');
        nodes[1].children[0].blockInside = true;
        fixture.componentRef.setInput('nodes', [...nodes]);
        fixture.detectChanges();

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 32);
        expect(tree.currentTree()[0].children[0].id).toBe('1.2');

        pointer('pointermove', 272, 212);
        expect(row('2.1').classList).toContain('tree-row--invalid');
        expect(host.querySelector<HTMLElement>('.drag-surface')?.style.cursor).toBe('no-drop');
        expect(tree.currentTree()[0].children[0].id).toBe('1.2');
        pointer('pointerup', 272, 212);
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it('moves a branch and its descendants together in the live preview', () => {
        const { host, row, pointer, tree } = render('live');
        const branch = tree.currentTree()[0].children[0];
        pointer('pointerdown', 48, 200, row('1.1'));
        pointer('pointermove', 304, 188);
        const previewLabels = Array.from(
            host.querySelectorAll('.drag-ghost .tree-row__label'),
            (label) => label.textContent?.trim()
        );
        expect(previewLabels).toEqual(['Item 1.1', 'Item 1.1.1', 'Item 1.1.2', 'Item 1.1.3']);
        expect(host.querySelectorAll('.tree-row--placeholder')).toHaveLength(4);
        expect(tree.currentTree().map((node) => node.id)).toEqual(['1', '2', '1.1']);
        expect(tree.currentTree()[2]).toEqual(branch);
        pointer('pointerup', 304, 188);
        expect(tree.currentTree()[2]).toEqual(branch);
    });

    it.each(['indicator', 'live'] as const)('drags an unchecked child of a checked parent alone in %s mode', (mode) => {
        const { fixture, host, row, pointer, tree, nodes } = render(mode);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();
        const checked = () => Array.from(
            host.querySelectorAll<HTMLElement>('[role="treeitem"][aria-checked="true"]'),
            (element) => element.dataset['rowId']
        );
        for (const id of ['1.2', '2.1']) {
            row(id).querySelector<HTMLButtonElement>('.tree-row__checkbox')!.click();
            fixture.detectChanges();
        }

        pointer('pointerdown', 272, 200, row('2.1.1'));
        pointer('pointermove', 4, 176);
        const source = mode === 'live' ? '.tree-row--placeholder' : '.tree-row--source';
        expect(Array.from(host.querySelectorAll(source))).toEqual([row('2.1.1')]);
        const label = mode === 'live' ? '.tree-row__label' : '.drag-plate';
        expect(host.querySelector(`.drag-ghost ${label}`)?.textContent?.trim()).toBe('Item 2.1.1');
        pointer('pointerup', 4, 176);

        const moved = tree.currentTree();
        expect(moved.map((node) => node.id)).toEqual(['2.1.1', '1', '2']);
        expect(moved[1]).toEqual(nodes[0]);
        expect(moved[2].children[0].children.map((node) => node.id)).toEqual(['2.1.2']);
        expect(checked()).toEqual(['1.2', '2.1']);
        tree.undo();
        fixture.detectChanges();
        expect(tree.currentTree()).toEqual(nodes);
        expect(checked()).toEqual(['1.2', '2.1']);
    });

    it('preserves the order of the selected roots and their visible children in live mode', () => {
        const { fixture, host, row, pointer, tree, nodes } = render('live');
        nodes[0].children[1].checked = true;
        nodes[1].children[0].checked = true;
        nodes[1].children[0].children[0].checked = true;
        fixture.componentRef.setInput('nodes', [...nodes]);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 304, 188);
        expect(host.querySelectorAll('.drag-ghost .tree-row__checkbox')).toHaveLength(4);
        expect(host.querySelector('.drag-ghost__count')).toBeNull();
        expect(tree.currentTree().map((node) => node.id)).toEqual(['1', '2', '1.2', '2.1']);
        pointer('pointerup', 304, 188);
        expect(tree.currentTree()[3]).toEqual(nodes[1].children[0]);
    });

    it.each([
        { count: 1, label: 'Item 1' },
        { count: 2, label: '2 элемента' },
        { count: 3, label: '3 элемента' },
        { count: 4, label: '4 элемента' }
    ])('shows up to three plates for $count checked roots in indicator mode', ({ count, label }) => {
        const { fixture, host, row, pointer } = render('indicator');
        const nodes = Array.from({ length: 5 }, (_, index) => ({
            id: String(index + 1), label: `Item ${index + 1}`, checked: index < count, children: []
        }));
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();

        pointer('pointerdown', 16, 200, row('1'));
        pointer('pointermove', 156);
        const preview = host.querySelector<HTMLElement>('.drag-ghost--chip')!;
        expect(preview.textContent?.trim()).toBe(label);
        expect(preview.classList.contains('drag-ghost--stacked')).toBe(count >= 2);
        expect(preview.classList.contains('drag-ghost--triple')).toBe(count >= 3);
        pointer('pointercancel', 156);
    });

    it.each(['indicator', 'live'] as const)('uses the %s preview for a checked group grabbed by a descendant', (mode) => {
        const { fixture, host, row, pointer, tree, nodes } = render(mode);
        nodes[0].children[1].checked = true;
        nodes[1].children[0].checked = true;
        nodes[1].children[0].children[0].checked = true;
        fixture.componentRef.setInput('nodes', [...nodes]);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();

        pointer('pointerdown', 272, 200, row('2.1.1'));
        const targetY = mode === 'live' ? 80 : 4;
        pointer('pointermove', targetY, 188);
        const preview = host.querySelector<HTMLElement>('.drag-ghost')!;
        if (mode === 'live') {
            expect(preview.classList).not.toContain('drag-ghost--chip');
            expect(preview.classList).not.toContain('drag-ghost--stacked');
            expect(Array.from(preview.querySelectorAll('.tree-row__label'), (label) => label.textContent?.trim()))
                .toEqual(['Item 1.2', 'Item 2.1', 'Item 2.1.1', 'Item 2.1.2']);
            expect(preview.style.transform).toBe('translate3d(100px, 0px, 0)');
            expect(host.querySelectorAll('.tree-row--placeholder')).toHaveLength(4);
        } else {
            expect(preview.classList).toContain('drag-ghost--stacked');
            expect(preview.classList).not.toContain('drag-ghost--triple');
            expect(preview.querySelectorAll('.drag-plate')).toHaveLength(1);
            expect(preview.textContent?.trim()).toBe('2 элемента');
            expect(preview.querySelector('.tree-row')).toBeNull();
            expect(preview.style.transform).toBe('translate3d(196px, 12px, 0)');
            expect(host.querySelectorAll('.tree-row--source')).toHaveLength(4);
            expect(host.querySelector('.tree-indicator')).not.toBeNull();
            expect(tree.currentTree()).toEqual(nodes);
        }
        pointer('pointerup', targetY, 188);
        expect(tree.currentTree().map((node) => node.id)).toEqual(['1.2', '2.1', '1', '2']);
        expect(tree.currentTree()[1]).toEqual(nodes[1].children[0]);
    });

    it('keeps checked rows in place when the last checked row is grabbed without changing its target', () => {
        const { fixture, row, pointer, tree } = render('live');
        const nodes = Array.from({ length: 10 }, (_, index) => ({
            id: String(index + 1),
            label: 'Item',
            children: [],
            checked: [1, 3, 5].includes(index)
        }));
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();

        pointer('pointerdown', 176, 200, row('6'));
        pointer('pointermove', 176, 205);
        expect(tree.currentTree()).toEqual(nodes);
        pointer('pointerup', 176, 205);
        expect(tree.canUndo()).toBe(false);
    });

    it('anchors the grabbed row to the pointer when a hidden checked subtree appears in the group', () => {
        const { fixture, row, pointer, tree } = render('live');
        const item = (id: string, checked = false, children: TreeNode[] = []): TreeNode => ({
            id, label: `Item ${id}`, children, checked
        });
        const nodes = [
            item('1', false, [item('1.1'), item('1.2', true)]),
            { ...item('2', false, [item('2.1', true, [item('2.1.1'), item('2.1.2')])]), collapsed: true },
            item('3', true),
            item('4'),
            item('5'),
            item('6'),
            item('7')
        ];
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();

        pointer('pointerdown', 144, 200, row('3'));
        // No other depth is available at the first possible group slot.
        for (const x of [205, 188, 212]) {
            pointer('pointermove', 144, x);
            expect(tree.currentTree()).toEqual(nodes);
            expect(row('2.1')).toBeNull();
        }

        pointer('pointermove', 176, 200);
        expect(row('2.1.2')).not.toBeNull();
        expect(row('3').style.transform).toBe('translateY(160px)');
        pointer('pointerup', 176, 200);
        expect(row('3').style.transform).toBe('translateY(160px)');
        expect(tree.canUndo()).toBe(true);
    });

    it.each([false, true])('lets a swipe scroll and starts a touch drag after a hold (dragHandle=%s)', (dragHandle) => {
        vi.useFakeTimers();
        const { fixture, host, row, touch, tree, nodes } = render();
        fixture.componentRef.setInput('dragHandle', dragHandle);
        fixture.detectChanges();
        const label = row('1.2').querySelector('.tree-row__label')!;
        touch(label, 'touchstart', 176);
        expect(touch(label, 'touchmove', 80).defaultPrevented).toBe(false);
        vi.advanceTimersByTime(300);
        fixture.detectChanges();
        expect(host.querySelector('.drag-surface')).toBeNull();
        touch(label, 'touchend', 80);

        touch(label, 'touchstart', 176);
        expect(touch(label, 'touchmove', 173).defaultPrevented).toBe(false);
        vi.advanceTimersByTime(299);
        fixture.detectChanges();
        expect(host.querySelector('.drag-surface')).toBeNull();
        vi.advanceTimersByTime(1);
        fixture.detectChanges();
        expect(host.querySelector('.drag-surface')).not.toBeNull();
        expect(touch(label, 'touchmove', 80).defaultPrevented).toBe(true);
        touch(label, 'touchcancel', 80);
        expect(host.querySelector('.drag-surface')).toBeNull();
        expect(tree.currentTree()).toEqual(nodes);
    });

    it.each([
        { gesture: 'a hold', move: false, slot: 5 },
        { gesture: 'a drag', move: true, slot: 7 }
    ])('releases $gesture at the original touch point after scrolling', ({ move, slot }) => {
        vi.useFakeTimers();
        const { fixture, host, viewport, row, touch, tree } = render('live');
        const nodes = Array.from({ length: 10 }, (_, index) => ({ id: String(index + 1), label: 'Item', children: [] }));
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('showDisclosure', false);
        fixture.detectChanges();

        const source = row('6');
        touch(source, 'touchstart', 176);
        vi.advanceTimersByTime(300);
        fixture.detectChanges();
        expect(host.querySelector('.drag-surface')).not.toBeNull();
        if (move) touch(source, 'touchmove', 144);

        viewport.scrollTop = 64;
        touch(source, 'touchend', 176);

        expect(tree.currentTree()[slot].id).toBe('6');
        expect(tree.canUndo()).toBe(move);
    });

    it('requires continuous hover to expand and restores the collapsed branch on Escape', () => {
        vi.useFakeTimers();
        const { row, pointer, fixture, tree, nodes } = render('indicator', true);
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 208);
        expect(row('2').classList).toContain('tree-row--collapsed-target');
        vi.advanceTimersByTime(400);
        pointer('pointermove', 176);
        vi.advanceTimersByTime(200);
        expect(row('2.1')).toBeNull();
        pointer('pointermove', 208);
        vi.advanceTimersByTime(500);
        fixture.detectChanges();
        expect(row('2.1')).not.toBeNull();
        expect(row('2').classList).not.toContain('tree-row--collapsed-target');
        expect(row('2').classList).toContain('tree-row--inside');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(tree.currentTree()).toEqual(nodes);
    });

    it.each([true, false])('hides an unchanged drop inside the parent (subtree highlighting=%s)', (highlight) => {
        const { fixture, host, row, pointer, tree, nodes } = render();
        fixture.componentRef.setInput('highlightDropZones', highlight);
        fixture.detectChanges();
        pointer('pointerdown', 240, 200, row('2.1'));
        pointer('pointermove', 208);
        expect(host.querySelector('.tree-row--inside, .tree-drop-subtree')).toBeNull();
        pointer('pointerup', 208);
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it('provides one tab stop and exposes check state and sibling positions on the row', () => {
        const { fixture, host, row } = render();
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();
        row('1').focus();
        row('1').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }));
        fixture.detectChanges();
        expect(document.activeElement).toBe(row('1.1'));
        expect(host.querySelectorAll('[tabindex="0"], button:not([tabindex="-1"])')).toHaveLength(1);
        expect(row('1.1').getAttribute('aria-posinset')).toBe('1');
        expect(row('1.1').getAttribute('aria-setsize')).toBe('2');
        row('1.1').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: ' ' }));
        fixture.detectChanges();
        expect(row('1.1').getAttribute('aria-checked')).toBe('true');
    });

    it('keeps reorder-only lists unselected on Space and Enter', () => {
        const { fixture, host, row } = render();
        fixture.componentRef.setInput('selectable', false);
        fixture.detectChanges();
        for (const key of [' ', 'Enter']) {
            row('1.2').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
            fixture.detectChanges();
            expect(host.querySelector('.tree-row--selected')).toBeNull();
        }
    });

    it('scrolls the viewport through the drag surface and updates the insertion line', () => {
        const { fixture, host, viewport, row, pointer } = render();
        fixture.componentRef.setInput('autoScroll', true);
        fixture.detectChanges();
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 70);
        const wheel = new WheelEvent('wheel', { clientX: 200, clientY: 70, deltaY: 32, cancelable: true });
        host.querySelector('.drag-surface')!.dispatchEvent(wheel);
        fixture.detectChanges();
        expect(wheel.defaultPrevented).toBe(true);
        expect(viewport.scrollTop).toBe(32);
        expect(host.querySelector<HTMLElement>('.tree-indicator')!.style.transform).toBe('translateY(95px)');
        pointer('pointercancel', 70);
    });

    it('scrolls an external scroll container while dragging', () => {
        const { fixture, host, content, row, pointer } = render();
        const external = document.createElement('div');
        external.getBoundingClientRect = () => new DOMRect(100, 0, 320, 256);
        content.getBoundingClientRect = () =>
            new DOMRect(100, -external.scrollTop, 320, parseFloat(content.style.height));
        fixture.componentRef.setInput('autoScroll', true);
        fixture.componentRef.setInput('scrollContainer', external);
        fixture.detectChanges();
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 70);
        const wheel = new WheelEvent('wheel', { clientX: 200, clientY: 70, deltaY: 32, cancelable: true });
        host.querySelector('.drag-surface')!.dispatchEvent(wheel);
        fixture.detectChanges();
        expect(wheel.defaultPrevented).toBe(true);
        expect(external.scrollTop).toBe(32);
        expect(host.querySelector<HTMLElement>('.tree-indicator')!.style.transform).toBe('translateY(95px)');
        pointer('pointercancel', 70);
    });

    it('updates the live position when the external list scrolls during a drag', () => {
        const { fixture, host, content, row, pointer, tree } = render('live');
        const nodes = Array.from({ length: 10 }, (_, index) => ({ id: String(index + 1), label: 'Item', children: [] }));
        const external = document.createElement('div');
        external.getBoundingClientRect = () => new DOMRect(100, 0, 320, 256);
        content.getBoundingClientRect = () =>
            new DOMRect(100, -external.scrollTop, 320, parseFloat(content.style.height));
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('showDisclosure', false);
        fixture.componentRef.setInput('autoScroll', true);
        fixture.componentRef.setInput('scrollContainer', external);
        fixture.detectChanges();

        pointer('pointerdown', 176, 200, row('6'));
        pointer('pointermove', 70);
        expect(tree.currentTree()[2].id).toBe('6');
        const wheel = new WheelEvent('wheel', { clientX: 200, clientY: 70, deltaY: 32, cancelable: true });
        host.querySelector('.drag-surface')!.dispatchEvent(wheel);
        fixture.detectChanges();
        expect(wheel.defaultPrevented).toBe(true);
        expect(external.scrollTop).toBe(32);
        expect(tree.currentTree()[3].id).toBe('6');
        pointer('pointerup', 70);
        expect(tree.currentTree()[3].id).toBe('6');
    });

    it.each(['indicator', 'live'] as const)('restores the scroll position and focus after cancelling a %s drag', (mode) => {
        vi.useFakeTimers();
        const { fixture, viewport, row, pointer } = render(mode);
        viewport.scrollTop = 32;
        pointer('pointerdown', 144, 200, row('1.2'));
        pointer('pointermove', 208);
        viewport.scrollTop = 224;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        fixture.detectChanges();
        vi.advanceTimersByTime(0);

        expect(viewport.scrollTop).toBe(32);
        expect(document.activeElement).toBe(row('1.2'));
    });

    function renderAnimated(mode: 'indicator' | 'live', reduced = false) {
        const fly = vi.fn(() => Promise.resolve());
        const view = render(mode, false, {
            reduced,
            tokens: () => ({ durationXl: 200, easingNormal: 'linear', reduced }),
            fly
        });
        const track = (id: string) => {
            const animate = vi.fn(() => ({
                playState: 'running',
                cancel: vi.fn(),
                finished: new Promise<void>(() => {})
            }));
            Object.defineProperty(view.row(id), 'animate', { value: animate });
            return animate;
        };
        return { ...view, fly, first: track('1.1.1'), second: track('1.1.2') };
    }

    it.each(['pointerup', 'pointercancel'])('keeps focus moved elsewhere during %s animation', async (endEvent) => {
        vi.useFakeTimers();
        const { host, row, pointer } = renderAnimated('live');
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 32);
        pointer(endEvent, 32);

        expect(host.querySelector('.drag-ghost')).not.toBeNull();
        row('2').focus();
        await Promise.resolve();
        vi.advanceTimersByTime(0);
        expect(document.activeElement).toBe(row('2'));
    });

    it('undoes a live move while the preview is still landing', async () => {
        const { host, row, pointer, tree, fixture, nodes } = renderAnimated('live');
        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 32);
        pointer('pointerup', 32);

        expect(host.querySelector('.drag-ghost')).not.toBeNull();
        expect(tree.currentTree()).not.toEqual(nodes);
        expect(tree.canUndo()).toBe(true);

        tree.undo();
        await Promise.resolve();
        fixture.detectChanges();
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
        expect(host.querySelector('.drag-ghost, .tree-row--placeholder')).toBeNull();
    });

    it('applies the new DOM order and both indicator animations in a single render', () => {
        const { row, pointer, fixture, first, second } = renderAnimated('indicator');
        pointer('pointerdown', 80, 200, row('1.1.1'));
        pointer('pointermove', 124);
        window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 200, clientY: 124 }));

        // A local change detection pass here used to expose the destination for one frame.
        expect(row('1.1.2').style.transform).toBe('translateY(96px)');
        expect(row('1.1.1').style.transform).toBe('translateY(64px)');
        fixture.detectChanges();
        expect(first).toHaveBeenCalledWith(
            [{ transform: 'translateY(64px)' }, { transform: 'translateY(96px)' }],
            expect.anything()
        );
        expect(second).toHaveBeenCalledWith(
            [{ transform: 'translateY(96px)' }, { transform: 'translateY(64px)' }],
            expect.anything()
        );
        expect(row('1.1.2').nextElementSibling).toBe(row('1.1.1'));
        expect(row('1.1.2').getAttribute('aria-posinset')).toBe('1');
        expect(row('1.1.1').getAttribute('aria-posinset')).toBe('2');
    });

    it('centers the indicator chip on the final group position after removing the source branches', () => {
        const { fixture, host, nodes, row, pointer, fly } = renderAnimated('indicator');
        nodes[0].children[0].checked = true;
        nodes[0].children[1].checked = true;
        fixture.componentRef.setInput('nodes', [...nodes]);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();

        pointer('pointerdown', 176, 200, row('1.2'));
        pointer('pointermove', 314);
        host.querySelector<HTMLElement>('.drag-ghost')!.getBoundingClientRect = () => new DOMRect(0, 0, 96, 32);
        pointer('pointerup', 314);

        // The last gap was at slot 10. The five moving rows now start at slot 5, at depth 2.
        expect(fly).toHaveBeenCalledWith(
            expect.anything(), expect.anything(), { x: 138, y: 144 }, expect.objectContaining({ fade: true })
        );
    });

    it.each(['pointerup', 'pointercancel'])('returns a scattered group to the grabbed row on %s without a move', async (end) => {
        const { fixture, nodes, row, pointer, fly, tree } = renderAnimated('live');
        nodes[0].children[1].checked = true;
        nodes[1].children[0].checked = true;
        fixture.componentRef.setInput('nodes', [...nodes]);
        fixture.componentRef.setInput('checkboxes', true);
        fixture.detectChanges();

        pointer('pointerdown', 240, 200, row('2.1'));
        const y = end === 'pointercancel' ? 80 : 245;
        pointer('pointermove', y);
        pointer(end, y);

        // Item 2.1 starts at slot 7, one row below the top of the combined preview.
        expect(fly).toHaveBeenCalledWith(
            expect.anything(), expect.anything(), { x: 114, y: 192 }, expect.anything()
        );
        await Promise.resolve();
        fixture.detectChanges();
        expect(tree.currentTree()).toEqual(nodes);
        expect(tree.canUndo()).toBe(false);
    });

    it('lands the live ghost on a stationary placeholder even on a quick release', async () => {
        const { row, pointer, fixture, first, second, fly, host } = renderAnimated('live');
        pointer('pointerdown', 80, 200, row('1.1.1'));
        pointer('pointermove', 124);
        expect(row('1.1.1').classList).toContain('tree-row--placeholder');
        pointer('pointerup', 124);
        expect(fly).toHaveBeenCalledWith(
            expect.anything(), { x: 126, y: 108 }, { x: 126, y: 96 }, expect.anything()
        );
        await Promise.resolve();
        fixture.detectChanges();
        expect(host.querySelector('.drag-ghost, .tree-row--placeholder')).toBeNull();
        expect(row('1.1.1').style.transform).toBe('translateY(96px)');
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    it('keeps ongoing moves and reverses from the current visual position in live mode', () => {
        const { row, pointer, second, fixture } = renderAnimated('live');
        pointer('pointerdown', 80, 200, row('1.1.1'));
        pointer('pointermove', 112);
        const initial = second.mock.results[0].value;
        pointer('pointermove', 144);
        expect(second).toHaveBeenCalledTimes(1);
        expect(initial.cancel).not.toHaveBeenCalled();

        row('1.1.2').getBoundingClientRect = () => new DOMRect(100, 79, 320, 32);
        pointer('pointermove', 80);
        expect(initial.cancel).toHaveBeenCalledOnce();
        expect(second).toHaveBeenLastCalledWith(
            [{ transform: 'translateY(79px)' }, { transform: 'translateY(96px)' }],
            expect.anything()
        );
        fixture.destroy();
        expect(second.mock.results[1].value.cancel).toHaveBeenCalledOnce();
    });

    it.each(['indicator', 'live'] as const)('skips movement with reduced motion in %s mode', (mode) => {
        const { row, pointer, first, second, fly } = renderAnimated(mode, true);
        pointer('pointerdown', 80, 200, row('1.1.1'));
        pointer('pointermove', 124);
        pointer('pointerup', 124);
        expect(row('1.1.2').nextElementSibling).toBe(row('1.1.1'));
        expect(first).not.toHaveBeenCalled();
        expect(second).not.toHaveBeenCalled();
        expect(fly).not.toHaveBeenCalled();
    });
});
