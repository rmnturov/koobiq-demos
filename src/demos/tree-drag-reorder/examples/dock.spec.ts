import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { MotionService } from '../engine/motion';
import { Dock } from './dock';

describe('Dock insertion indicator', () => {
    it.each(['pointerup', 'pointercancel'])('returns the original tile without an opacity transition on %s', async (end) => {
        let finishLanding!: () => void;
        const landing = new Promise<void>((resolve) => { finishLanding = resolve; });
        const fly = vi.fn(() => landing);
        TestBed.configureTestingModule({
            providers: [{ provide: MotionService, useValue: { reduced: false, tokens: () => ({}), fly } }]
        });
        const fixture = TestBed.createComponent(Dock);
        fixture.componentRef.setInput('mode', 'ghost');
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const dock = host.querySelector<HTMLElement>('.dock')!;
        dock.getBoundingClientRect = () => new DOMRect(0, 0, 306, 84);
        const source = dock.querySelector<HTMLElement>('.dock-tile')!;
        const pointer = (type: string, x: number, target: EventTarget = window) => {
            target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: 40 }));
            fixture.detectChanges();
        };

        pointer('pointerdown', 35, source);
        pointer('pointermove', 115);
        expect(getComputedStyle(source).transition).toContain('opacity');
        pointer(end, 115);

        expect(fly).toHaveBeenCalledWith(
            host.querySelector('.dock-ghost'),
            expect.anything(),
            expect.anything(),
            expect.objectContaining({ fade: false })
        );
        expect(source.classList).toContain('dock-tile--source');

        finishLanding();
        await landing;
        fixture.detectChanges();
        expect(host.querySelector('.dock-ghost')).toBeNull();
        expect(source.classList).not.toContain('dock-tile--source');
        expect(getComputedStyle(source).transition).not.toContain('opacity');
    });

    it.each(['empty', 'skeleton', 'ghost'] as const)('animates both directions in %s mode', (mode) => {
        TestBed.configureTestingModule({
            providers: [{
                provide: MotionService,
                useValue: {
                    reduced: false,
                    tokens: () => ({ durationXl: 150, easingNormal: 'linear' }),
                    fly: () => Promise.resolve()
                }
            }]
        });
        const fixture = TestBed.createComponent(Dock);
        fixture.componentRef.setInput('mode', mode);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const dock = host.querySelector<HTMLElement>('.dock')!;
        dock.getBoundingClientRect = () => new DOMRect(0, 0, 306, 84);
        const source = dock.querySelector<HTMLElement>('[data-app-id="grid"]')!;
        const box = dock.querySelector<HTMLElement>('[data-app-id="box"]')!;
        const cancel = vi.fn();
        const animate = vi.fn(() => ({ cancel, finished: new Promise<void>(() => {}) }));
        Object.defineProperty(box, 'animate', { value: animate });
        let boxX = 158;
        box.getBoundingClientRect = () => new DOMRect(boxX, 10, 64, 64);
        const pointer = (type: string, x: number, target: EventTarget = window) => {
            target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: 40 }));
            fixture.detectChanges();
        };

        pointer('pointerdown', 116, source);
        pointer('pointermove', 220);
        if (mode === 'ghost') {
            expect(animate).not.toHaveBeenCalled();
            pointer('pointerup', 220);
        }
        expect(animate).toHaveBeenLastCalledWith(
            [{ transform: 'translateX(148px)' }, { transform: 'translateX(74px)' }],
            { duration: 150, easing: 'linear' }
        );
        expect(box.getAttribute('aria-posinset')).toBe('2');

        boxX = 120;
        if (mode === 'ghost') {
            fixture.componentInstance.undo();
            fixture.detectChanges();
        } else {
            pointer('pointermove', 116);
            pointer('pointerup', 116);
        }
        expect(cancel).toHaveBeenCalledOnce();
        expect(animate).toHaveBeenLastCalledWith(
            [{ transform: 'translateX(110px)' }, { transform: 'translateX(148px)' }],
            { duration: 150, easing: 'linear' }
        );
        expect(box.getAttribute('aria-posinset')).toBe('3');
    });

    it.each(['empty', 'skeleton'] as const)('commits a short touch drag into a new slot in %s mode', (mode) => {
        vi.useFakeTimers();
        try {
            TestBed.configureTestingModule({
                providers: [{ provide: MotionService, useValue: { reduced: true } }]
            });
            const fixture = TestBed.createComponent(Dock);
            fixture.componentRef.setInput('mode', mode);
            fixture.detectChanges();
            const dock = fixture.nativeElement.querySelector('.dock') as HTMLElement;
            const tile = dock.querySelector<HTMLElement>('.dock-tile')!;
            dock.getBoundingClientRect = () => new DOMRect(0, 0, 306, 84);
            const touch = (type: string, clientX: number) => {
                const point = { identifier: 1, clientX, clientY: 40 } as Touch;
                tile.dispatchEvent(new TouchEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    touches: type === 'touchend' ? [] : [point],
                    changedTouches: [point]
                }));
                fixture.detectChanges();
            };

            touch('touchstart', 73);
            vi.advanceTimersByTime(300);
            fixture.detectChanges();
            touch('touchmove', 80);
            expect(tile.getAttribute('aria-posinset')).toBe('2');
            touch('touchend', 80);
            expect(tile.getAttribute('aria-posinset')).toBe('2');
            expect(fixture.componentInstance.canUndo()).toBe(true);
        } finally {
            vi.useRealTimers();
        }
    });

    it.each([306, 254])('maps both end gaps to the correct order at width %i', (width) => {
        TestBed.configureTestingModule({
            providers: [{ provide: MotionService, useValue: { reduced: true } }]
        });
        const fixture = TestBed.createComponent(Dock);
        fixture.componentRef.setInput('mode', 'ghost');
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const dock = host.querySelector<HTMLElement>('.dock')!;
        dock.getBoundingClientRect = () => new DOMRect(0, 0, width, 84);
        const tiles = () => Array.from(dock.querySelectorAll<HTMLElement>('.dock-tile'));
        const original = tiles();
        const source = original[0];
        const pointer = (type: string, x: number, target: EventTarget = window) => {
            target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: 40 }));
            fixture.detectChanges();
        };

        // Moving to another slot shows the indicator and reorders on drop.
        const previous = source.style.transform;
        pointer('pointerdown', 35, source);
        pointer('pointermove', width - 5);
        const dragCursor = () => host.querySelector<HTMLElement>('.dock-drag-surface')?.style.cursor;
        expect(dragCursor()).toBe('grabbing');
        pointer('pointermove', width + 60);
        expect(dragCursor()).toBe('no-drop');
        pointer('pointermove', width - 5);
        expect(dragCursor()).toBe('grabbing');
        expect(source.style.transform).toBe(previous);
        expect(dock.querySelector<HTMLElement>('.dock-indicator')!.style.transform).toBe(`translateX(${width - 6}px)`);
        pointer('pointerup', width - 5);
        expect(dragCursor()).toBeUndefined();
        expect(source.getAttribute('aria-posinset')).toBe('4');
        expect(dock.querySelector('.dock-indicator')).toBeNull();
        tiles().forEach((tile, index) => {
            expect(tile).toBe(original[(index + 1) % original.length]);
            expect(tile.getAttribute('aria-posinset')).toBe(String(index + 1));
        });

        fixture.componentInstance.undo();
        fixture.detectChanges();
        expect(source.getAttribute('aria-posinset')).toBe('1');

        // Dropping the first tile at its own (first) position hides the indicator.
        pointer('pointerdown', 35, source);
        pointer('pointermove', 5);
        expect(dock.querySelector('.dock-indicator')).toBeNull();
        pointer('pointerup', 5);
        expect(source.getAttribute('aria-posinset')).toBe('1');

        // The same applies to the last tile at the last position.
        const last = tiles()[3];
        pointer('pointerdown', width - 35, last);
        pointer('pointermove', width - 5);
        expect(dock.querySelector('.dock-indicator')).toBeNull();
        pointer('pointerup', width - 5);
        expect(last.getAttribute('aria-posinset')).toBe('4');
    });

    it('undoes a dock move while the preview is still landing', async () => {
        TestBed.configureTestingModule({
            providers: [{
                provide: MotionService,
                useValue: { reduced: false, tokens: () => ({}), fly: () => Promise.resolve() }
            }]
        });
        const fixture = TestBed.createComponent(Dock);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const dock = host.querySelector<HTMLElement>('.dock')!;
        dock.getBoundingClientRect = () => new DOMRect(0, 0, 306, 84);
        const tiles = () => Array.from(dock.querySelectorAll<HTMLElement>('.dock-tile'));
        const original = tiles();
        const pointer = (type: string, x: number, target: EventTarget = window) => {
            target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: 40 }));
            fixture.detectChanges();
        };

        pointer('pointerdown', 35, original[0]);
        pointer('pointermove', 301);
        pointer('pointerup', 301);
        expect(tiles()[3]).toBe(original[0]);
        expect(host.querySelector('.dock-ghost')).not.toBeNull();
        expect(fixture.componentInstance.canUndo()).toBe(true);

        fixture.componentInstance.undo();
        await Promise.resolve();
        fixture.detectChanges();
        expect(tiles()).toEqual(original);
        expect(fixture.componentInstance.canUndo()).toBe(false);
        expect(host.querySelector('.dock-ghost, .dock-tile--hidden')).toBeNull();
    });
});
