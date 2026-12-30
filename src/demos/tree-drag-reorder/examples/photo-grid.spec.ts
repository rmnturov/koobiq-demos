import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MotionService } from '../engine/motion';
import { PhotoGrid } from './photo-grid';

describe('PhotoGrid interactions', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    function render(motion: Record<string, unknown> = { reduced: true, tokens: () => ({ reduced: true }) }) {
        TestBed.configureTestingModule({
            providers: [{ provide: MotionService, useValue: motion }]
        });
        const fixture = TestBed.createComponent(PhotoGrid);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const grid = host.querySelector<HTMLElement>('.photo-grid')!;
        grid.getBoundingClientRect = () => new DOMRect(0, 0, 320, 160);
        (
            fixture.componentInstance as unknown as { gridWidth: { set(value: number): void } }
        ).gridWidth.set(320);
        fixture.detectChanges();

        const tile = (id: string) => host.querySelector<HTMLElement>(`.photo-tile[data-photo-id="${id}"]`)!;
        const button = (id: string) => tile(id).querySelector<HTMLButtonElement>('.photo-tile__image')!;
        const tiles = () => Array.from(host.querySelectorAll<HTMLElement>('.photo-tile'));
        const orderIds = () => tiles().map((element) => element.dataset['photoId']);
        const selectedIds = () =>
            tiles()
                .filter((element) => element.classList.contains('photo-tile--selected'))
                .map((element) => element.dataset['photoId']);
        const pointer = (type: string, x: number, y: number, target: EventTarget = window) => {
            target.dispatchEvent(
                new PointerEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    pointerId: 1,
                    clientX: x,
                    clientY: y,
                    button: 0,
                    buttons: type === 'pointerup' ? 0 : 1,
                    pointerType: 'mouse',
                    isPrimary: true
                })
            );
            fixture.detectChanges();
        };
        return { fixture, host, grid, tile, button, tiles, orderIds, selectedIds, pointer };
    }

    it('starts with two photos selected, selects one on click, and restores the initial selection on reset', () => {
        const { fixture, button, selectedIds } = render();
        expect(selectedIds()).toEqual(['1', '2']);
        expect(button('1').getAttribute('aria-pressed')).toBe('true');
        expect(button('2').getAttribute('aria-pressed')).toBe('true');
        expect(button('1').getAttribute('tabindex')).toBe('0');
        expect(button('2').getAttribute('tabindex')).toBe('-1');

        button('2').click();
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['2']);
        expect(button('2').getAttribute('aria-pressed')).toBe('true');
        expect(button('2').getAttribute('tabindex')).toBe('0');

        fixture.componentInstance.reset();
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['1', '2']);
    });

    it('supports Shift range, Cmd/Ctrl toggle, Escape and empty-area click', () => {
        const { fixture, host, button, selectedIds } = render();
        button('2').click();
        fixture.detectChanges();

        button('4').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['2', '3', '4']);

        button('3').dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }));
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['2', '4']);

        button('1').dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['1', '2', '4']);

        button('1').focus();
        button('1').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
        fixture.detectChanges();
        expect(selectedIds()).toEqual([]);

        button('5').click();
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['5']);
        host.querySelector('.photo-grid')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(selectedIds()).toEqual([]);
    });

    it('clears selection on Escape and continues keyboard navigation from the same tile', () => {
        const { fixture, button, selectedIds } = render();
        const press = (key: string) => {
            document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
            fixture.detectChanges();
        };
        button('1').focus();
        press('ArrowRight');
        press('Escape');
        expect(selectedIds()).toEqual([]);
        expect(document.activeElement).toBe(button('2'));
        expect(button('2').getAttribute('tabindex')).toBe('0');
        expect(button('2').getAttribute('aria-pressed')).toBe('false');
        press('ArrowDown');
        expect(document.activeElement).toBe(button('5'));
        expect(selectedIds()).toEqual(['5']);
    });

    it('moves focus and single selection with arrow keys', () => {
        const { fixture, button, selectedIds } = render();
        button('1').focus();
        fixture.detectChanges();

        button('1').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }));
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['2']);
        expect(document.activeElement).toBe(button('2'));

        button('2').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }));
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['5']);
        expect(document.activeElement).toBe(button('5'));

        button('5').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Home' }));
        fixture.detectChanges();
        expect(selectedIds()).toEqual(['1']);
        expect(document.activeElement).toBe(button('1'));
    });

    it('drags a single unselected photo without a badge or frame and selects it after drop', () => {
        const { fixture, host, tile, button, orderIds, selectedIds, pointer } = render();
        button('1').focus();
        button('1').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
        fixture.detectChanges();
        pointer('pointerdown', 40, 30, tile('1'));
        pointer('pointermove', 45, 30);
        const dragCursor = () => host.querySelector<HTMLElement>('.photo-drag-surface')?.style.cursor;
        expect(dragCursor()).toBe('grabbing');
        pointer('pointermove', 360, 30);
        expect(dragCursor()).toBe('no-drop');
        pointer('pointermove', 160, 30);
        expect(dragCursor()).toBe('grabbing');

        const ghost = host.querySelector<HTMLElement>('.photo-ghost')!;
        expect(ghost).not.toBeNull();
        expect(ghost.querySelector('.photo-ghost__counter')).toBeNull();
        expect(ghost.querySelector('.photo-ghost__stack-back')).toBeNull();
        expect(host.querySelectorAll('.photo-tile--selected')).toHaveLength(0);
        expect(tile('1').classList).toContain('photo-tile--hidden');
        expect(orderIds()).toEqual(['2', '1', '3', '4', '5']);

        pointer('pointerup', 160, 30);
        expect(dragCursor()).toBeUndefined();
        expect(host.querySelector('.photo-ghost')).toBeNull();
        expect(selectedIds()).toEqual(['1']);
        expect(orderIds()).toEqual(['2', '1', '3', '4', '5']);
    });

    it.each(['pointerup', 'pointercancel'])('returns keyboard focus after %s', (end) => {
        const { fixture, tile, button, pointer } = render();
        button('1').click();
        button('1').focus();
        pointer('pointerdown', 40, 30, tile('1'));
        pointer('pointermove', 160, 30);
        // Simulate the browser dropping focus when the source becomes hidden.
        button('1').blur();
        pointer(end, 160, 30);
        expect(document.activeElement).toBe(button('1'));
        button('1').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }));
        fixture.detectChanges();
        expect(document.activeElement).toBe(button(end === 'pointerup' ? '3' : '2'));
    });

    it.each(['Escape', 'empty space'])('respects deselection via %s during landing', async (action) => {
        const { fixture, host, grid, tile, button, pointer, selectedIds } = render({
            reduced: false,
            tokens: () => ({ durationXl: 200, easingNormal: 'linear' })
        });
        pointer('pointerdown', 40, 30, tile('1'));
        pointer('pointermove', 160, 30);
        const ghost = host.querySelector<HTMLElement>('.photo-ghost')!;
        const finished = Promise.resolve();
        ghost.animate = vi.fn().mockReturnValue({ finished });
        pointer('pointerup', 160, 30);
        if (action === 'Escape') {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        } else {
            pointer('pointerdown', 310, 150, grid);
        }
        await finished;
        fixture.detectChanges();
        expect(host.querySelector('.photo-ghost')).toBeNull();
        expect(selectedIds()).toEqual([]);
        if (action === 'Escape') expect(document.activeElement).toBe(button('1'));
        else expect(document.activeElement).not.toBe(button('1'));
    });

    it('drags the default selection as a group with a stack preview and counter', () => {
        const { host, tile, orderIds, selectedIds, pointer } = render();
        expect(selectedIds()).toEqual(['1', '2']);

        pointer('pointerdown', 40, 30, tile('1'));
        pointer('pointermove', 45, 30);
        pointer('pointermove', 160, 30);

        const ghost = host.querySelector<HTMLElement>('.photo-ghost')!;
        expect(ghost.querySelector('.photo-ghost__stack-back.photo-ghost__image--2')).not.toBeNull();
        expect(ghost.querySelector('.photo-ghost__image--1:not(.photo-ghost__stack-back)')).not.toBeNull();
        expect(ghost.querySelector('.photo-ghost__counter')?.textContent?.trim()).toBe('2');
        expect(tile('1').classList).toContain('photo-tile--hidden');
        expect(tile('2').classList).toContain('photo-tile--hidden');
        expect(orderIds()).toEqual(['3', '1', '2', '4', '5']);

        pointer('pointerup', 160, 30);
        expect(selectedIds()).toEqual(['1', '2']);
    });

    it('puts the grabbed photo in front even when it is second in the selection', () => {
        const { host, tile, pointer } = render();

        pointer('pointerdown', 130, 30, tile('2'));
        pointer('pointermove', 145, 30);
        expect(host.querySelector('.photo-ghost__stack-back.photo-ghost__image--1')).not.toBeNull();
        expect(host.querySelector('.photo-ghost__image--2:not(.photo-ghost__stack-back)')).not.toBeNull();
        pointer('pointercancel', 145, 30);
    });

    it('keeps a tile moving to the same cell and reverses from its current position when the target changes', () => {
        const { tile, pointer, orderIds } = render({
            reduced: false,
            tokens: () => ({ durationXl: 200, easingNormal: 'linear' })
        });
        const fourth = tile('4');
        const animate = vi.fn(() => ({
            playState: 'running',
            cancel: vi.fn(),
            finished: new Promise<void>(() => {})
        }));
        Object.defineProperty(fourth, 'animate', { value: animate });

        pointer('pointerdown', 160, 120, tile('5'));
        pointer('pointermove', 40, 30);
        const initial = animate.mock.results[0].value;
        fourth.getBoundingClientRect = () => new DOMRect(52, 84, 101, 76);
        pointer('pointermove', 160, 30);
        expect(orderIds()).toEqual(['1', '5', '2', '3', '4']);
        expect(animate).toHaveBeenCalledOnce();
        expect(initial.cancel).not.toHaveBeenCalled();

        pointer('pointermove', 160, 120);
        expect(initial.cancel).toHaveBeenCalledOnce();
        expect(animate).toHaveBeenLastCalledWith(
            [{ transform: 'translate(52px, 84px)' }, { transform: 'translate(0px, 84px)' }],
            expect.anything()
        );
        pointer('pointerup', 160, 120);
    });

    it('animates both swapped tiles with FLIP and allows undo during landing', async () => {
        const animate = vi.fn().mockImplementation(() => ({
            playState: 'running',
            cancel: vi.fn(),
            finished: Promise.resolve()
        }));
        const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
        Object.defineProperty(Element.prototype, 'animate', { configurable: true, writable: true, value: animate });
        try {
            const { fixture, host, tile, button, orderIds, pointer } = render({
                reduced: false,
                tokens: () => ({ durationXl: 200, easingNormal: 'linear', reduced: false }),
                fly: () => Promise.resolve()
            });
            button('1').click();
            pointer('pointerdown', 40, 30, tile('1'));
            pointer('pointermove', 45, 30);
            pointer('pointermove', 160, 30);
            const step = (320 - 16) / 3 + 8;
            const frames = animate.mock.calls.map((call) => call[0]);
            expect(frames).toContainEqual([
                { transform: 'translate(0px, 0px)' },
                { transform: `translate(${step}px, 0px)` }
            ]);
            expect(frames).toContainEqual([
                { transform: `translate(${step}px, 0px)` },
                { transform: 'translate(0px, 0px)' }
            ]);
            pointer('pointerup', 160, 30);
            expect(orderIds()).toEqual(['2', '1', '3', '4', '5']);
            expect(host.querySelector('.photo-ghost')).not.toBeNull();
            expect(fixture.componentInstance.canUndo()).toBe(true);

            fixture.componentInstance.undo();
            await Promise.resolve();
            fixture.detectChanges();
            expect(orderIds()).toEqual(['1', '2', '3', '4', '5']);
            expect(fixture.componentInstance.canUndo()).toBe(false);
            expect(host.querySelector('.photo-ghost, .photo-tile--hidden')).toBeNull();
        } finally {
            if (descriptor) Object.defineProperty(Element.prototype, 'animate', descriptor);
            else delete (Element.prototype as Partial<Element>).animate;
        }
    });
});
