import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    afterRenderEffect,
    computed,
    inject,
    input,
    signal,
    viewChild
} from '@angular/core';

import { type DragCursor, dragCursor as dragCursorFor } from '../engine/cursors';
import { MotionService } from '../engine/motion';
import { TouchDrag } from '../engine/touch-drag';

export type DockMode = 'ghost' | 'skeleton' | 'empty';

interface DockApp {
    id: string;
    tone: 'green' | 'blue' | 'dark' | 'red';
    label: string;
}

const APPS: readonly DockApp[] = [
    { id: 'phone', tone: 'green', label: 'Телефон' },
    { id: 'grid', tone: 'blue', label: 'Приложения' },
    { id: 'box', tone: 'dark', label: 'Коробка' },
    { id: 'case', tone: 'red', label: 'Портфель' }
];

const TILE = 64;
const GAP = 10;
const PADDING = 10;

function tileSizeFor(width: number): number {
    return (width - 2 * PADDING - (APPS.length - 1) * GAP) / APPS.length;
}

interface PendingDrag {
    pointerId: number;
    x: number;
    y: number;
    id: string;
}

interface DragSession {
    pointerId: number;
    id: string;
    originOrder: string[];
    rest: string[];
    slot: number;
    originSlot: number;
}

@Component({
    selector: 'app-dock',
    templateUrl: './dock.html',
    styleUrl: './dock.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class.dock-host--dragging]': 'dragging()'
    }
})
export class Dock {
    readonly mode = input<DockMode>('empty');

    protected readonly apps = APPS;
    protected readonly order = signal<string[]>(APPS.map((app) => app.id));
    protected readonly dragging = signal(false);
    protected readonly holding = signal(false);
    readonly canUndo = signal(false);
    protected readonly announcement = signal('');
    protected readonly ghost = signal<DockApp | null>(null);
    protected readonly ghostPos = signal({ x: 0, y: 0 });
    protected readonly tileSize = signal(TILE);
    protected readonly indicatorSlot = signal<number | null>(null);
    protected readonly dragCursor = signal<DragCursor>('grabbing');
    protected readonly activeId = signal<string | null>(null);

    protected readonly slots = computed(() => {
        const order = this.order();
        const mode = this.mode();
        const dragging = this.dragging() || this.holding();
        const active = this.activeId();

        return order.map((id, index) => {
            const app = this.apps.find((item) => item.id === id)!;
            const isDragged = dragging && app.id === active;
            const hidden = isDragged && mode === 'empty';
            const skeleton = isDragged && mode === 'skeleton';
            const source = isDragged && mode === 'ghost';
            return {
                ...app,
                index,
                hidden,
                skeleton,
                source
            };
        });
    });

    protected readonly indicatorX = computed(() => {
        const slot = this.indicatorSlot();
        return slot === null ? 0 : PADDING + slot * (this.tileSize() + GAP) - GAP / 2 - 1;
    });

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly motion = inject(MotionService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly touchDrag = new TouchDrag(this.host.nativeElement, this.destroyRef);
    private readonly dockEl = viewChild<ElementRef<HTMLElement>>('dock');
    private readonly ghostEl = viewChild<ElementRef<HTMLElement>>('ghostEl');
    private readonly tileAnimations = new Map<string, Animation>();
    private renderedOrder = this.order();
    private beforeReorder = new Map<string, number>();

    private history: string[][] = [];
    private pending: PendingDrag | null = null;
    private drag: DragSession | null = null;
    private flyActive = false;
    private ghostRun = 0;

    constructor() {
        afterRenderEffect({
            earlyRead: () => {
                const order = this.order();
                const hiddenId = this.mode() === 'empty' ? this.activeId() : null;
                const reduced = this.motion.reduced;
                const dock = this.dockEl()?.nativeElement;
                const moves: { id: string; element: HTMLElement; from: number; to: number }[] = [];

                if (!reduced && dock && order !== this.renderedOrder && this.beforeReorder.size) {
                    const step = tileSizeFor(dock.getBoundingClientRect().width) + GAP;
                    for (const element of dock.querySelectorAll<HTMLElement>('.dock-tile')) {
                        const id = element.dataset['appId'];
                        if (!id || id === hiddenId) continue;
                        const index = order.indexOf(id);
                        const from = this.beforeReorder.get(id);
                        const to = index * step;
                        if (this.renderedOrder[index] !== id && from !== undefined && Math.abs(from - to) >= 0.5) {
                            moves.push({ id, element, from, to });
                        }
                    }
                }

                const tokens = moves.length ? this.motion.tokens(this.host.nativeElement) : null;
                return { order, hiddenId, reduced, moves, tokens };
            },
            write: (state) => {
                const { order, hiddenId, reduced, moves, tokens } = state();
                for (const [id, animation] of this.tileAnimations) {
                    if (!reduced && id !== hiddenId && this.renderedOrder.indexOf(id) === order.indexOf(id)) continue;
                    animation.cancel();
                    this.tileAnimations.delete(id);
                }
                this.renderedOrder = order;
                this.beforeReorder.clear();

                if (!tokens) return;
                for (const { id, element, from, to } of moves) {
                    if (typeof element.animate !== 'function') continue;
                    const animation = element.animate(
                        [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }],
                        { duration: tokens.durationXl, easing: tokens.easingNormal }
                    );
                    this.tileAnimations.set(id, animation);
                    animation.finished.then(
                        () => {
                            if (this.tileAnimations.get(id) === animation) this.tileAnimations.delete(id);
                        },
                        () => undefined
                    );
                }
            }
        });
        this.destroyRef.onDestroy(() => {
            for (const animation of this.tileAnimations.values()) animation.cancel();
            this.tileAnimations.clear();
            this.detachListeners();
        });
    }

    reset(): void {
        this.finishImmediately();
        this.reorder(this.apps.map((app) => app.id));
        this.history = [];
        this.canUndo.set(false);
        this.announcement.set('Док возвращён в исходный порядок');
    }

    undo(): void {
        if (this.drag) return;
        const previous = this.history.pop();
        if (!previous) return;
        this.finishImmediately();
        this.reorder(previous);
        this.canUndo.set(this.history.length > 0);
        this.announcement.set('Перемещение отменено');
    }

    protected onPointerDown(event: PointerEvent, app: DockApp): void {
        if (event.pointerType === 'touch' || (event.button !== 0 && event.pointerType === 'mouse')) return;
        if (this.drag || this.pending || this.flyActive || this.touchDrag.tracking) return;
        this.pending = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, id: app.id };
        this.host.nativeElement.classList.add('dock-host--pressing');
        window.addEventListener('pointermove', this.onPointerMove, { passive: false });
        window.addEventListener('pointerup', this.onPointerUp);
        window.addEventListener('pointercancel', this.onPointerCancel);
        window.addEventListener('blur', this.onWindowBlur);
    }

    protected onTouchStart(event: TouchEvent, app: DockApp): void {
        if (this.drag || this.pending || this.flyActive) return;

        this.touchDrag.start(event, {
            start: (origin, current) => {
                this.beginDrag({ pointerId: origin.identifier, x: origin.clientX, y: origin.clientY, id: app.id });
                this.moveDrag(current.clientX, current.clientY);
            },
            move: ({ clientX, clientY }) => this.moveDrag(clientX, clientY),
            drop: ({ clientX, clientY }) => this.complete(clientX, clientY),
            cancel: () => this.cancel()
        });
    }

    private readonly onPointerMove = (event: PointerEvent): void => {
        if (this.pending && !this.drag) {
            const pending = this.pending;
            if (event.pointerId !== pending.pointerId) return;
            if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < 4) return;
            this.pending = null;
            this.beginDrag(pending);
        }

        const drag = this.drag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        event.preventDefault();
        this.moveDrag(event.clientX, event.clientY);
    };

    private moveDrag(clientX: number, clientY: number): void {
        const half = this.tileSize() / 2;
        this.ghostPos.set({ x: clientX - half, y: clientY - half });
        const inside = this.insideDock(clientX, clientY);
        this.dragCursor.set(dragCursorFor(inside));
        if (inside) this.updateSlot(clientX);
        else this.indicatorSlot.set(null);
    }

    private readonly onPointerUp = (event: PointerEvent): void => {
        if (this.pending && event.pointerId === this.pending.pointerId) {
            this.finishPending();
            return;
        }
        const drag = this.drag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        this.complete(event.clientX, event.clientY);
    };

    private readonly onPointerCancel = (event: PointerEvent): void => {
        if (this.pending && event.pointerId === this.pending.pointerId) {
            this.finishPending();
            return;
        }
        if (this.drag && event.pointerId === this.drag.pointerId) this.cancel();
    };

    private readonly onWindowBlur = (): void => this.cancel();

    private readonly onKeydown = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || !this.drag) return;
        event.preventDefault();
        event.stopPropagation();
        this.cancel();
    };

    private beginDrag(pending: PendingDrag): void {
        const originOrder = [...this.order()];
        const rest = originOrder.filter((id) => id !== pending.id);
        const slot = originOrder.indexOf(pending.id);
        const drag: DragSession = {
            pointerId: pending.pointerId,
            id: pending.id,
            originOrder,
            rest,
            slot,
            originSlot: slot
        };
        this.drag = drag;
        this.dragging.set(true);
        this.holding.set(false);
        this.activeId.set(pending.id);
        this.ghost.set(this.apps.find((app) => app.id === pending.id) ?? null);
        const width = this.dockEl()!.nativeElement.getBoundingClientRect().width;
        this.tileSize.set(tileSizeFor(width));
        this.announcement.set('');
        this.host.nativeElement.classList.remove('dock-host--pressing');
        this.host.nativeElement.classList.add('dock-host--dragging');
        window.addEventListener('keydown', this.onKeydown, true);
    }

    private updateSlot(clientX: number): void {
        const drag = this.drag;
        const dock = this.dockEl()?.nativeElement;
        if (!drag || !dock) return;
        const x = clientX - dock.getBoundingClientRect().left - PADDING + GAP / 2;
        const position = x / (this.tileSize() + GAP);
        if (this.mode() === 'ghost') {
            // The line is a gap among all tiles. The insertion index excludes the source tile.
            const gap = Math.min(this.apps.length, Math.max(0, Math.round(position)));
            drag.slot = gap > drag.originSlot ? gap - 1 : gap;
            this.indicatorSlot.set(drag.slot === drag.originSlot ? null : gap);
            return;
        }
        const slot = Math.min(drag.rest.length, Math.max(0, Math.floor(position)));
        if (slot === drag.slot) return;
        drag.slot = slot;
        const next = [...drag.rest];
        next.splice(slot, 0, drag.id);
        this.reorder(next);
    }

    private reorder(next: string[]): void {
        const order = this.order();
        if (next.every((id, index) => id === order[index])) return;

        // Capture visible positions before Angular moves the DOM, including any interrupted animation.
        const dock = this.dockEl()?.nativeElement;
        if (dock && !this.motion.reduced) {
            const origin = dock.getBoundingClientRect().left + PADDING;
            for (const tile of dock.querySelectorAll<HTMLElement>('.dock-tile')) {
                const id = tile.dataset['appId'];
                if (id) this.beforeReorder.set(id, tile.getBoundingClientRect().left - origin);
            }
        }
        this.order.set(next);
    }

    private insideDock(clientX: number, clientY: number): boolean {
        const rect = this.dockEl()?.nativeElement.getBoundingClientRect();
        if (!rect) return true;
        return (
            clientX >= rect.left - 40 &&
            clientX <= rect.right + 40 &&
            clientY >= rect.top - 40 &&
            clientY <= rect.bottom + 40
        );
    }

    private complete(clientX: number, clientY: number): void {
        const drag = this.drag;
        if (!drag) return;
        const dock = this.dockEl()?.nativeElement;
        if (!this.insideDock(clientX, clientY)) {
            this.cancel();
            return;
        }

        this.updateSlot(clientX);
        const slot = drag.slot;
        if (this.mode() === 'ghost') {
            const next = [...drag.rest];
            next.splice(slot, 0, drag.id);
            this.reorder(next);
        }

        const committed = [...this.order()];
        const unchanged = committed.join(',') === drag.originOrder.join(',');
        const from = { ...this.ghostPos() };

        const dockRect = dock?.getBoundingClientRect();
        const landingIndex = Math.max(0, this.order().indexOf(drag.id));
        const to = dockRect
            ? {
                  x: dockRect.left + PADDING + landingIndex * (this.tileSize() + GAP),
                  y: dockRect.top + PADDING
              }
            : from;

        if (!unchanged) {
            this.history.push([...drag.originOrder]);
            this.canUndo.set(true);
        }

        this.holding.set(true);
        this.endDragCommon();
        this.flyGhost(from, to, {
            fade: false,
            exit: false,
            onDone: () => {
                this.ghost.set(null);
                this.activeId.set(null);
                this.holding.set(false);
                this.announcement.set(`Позиция ${slot + 1} из ${this.order().length}`);
            }
        });
    }

    private cancel(): void {
        const drag = this.drag;
        if (!drag) {
            this.finishPending();
            return;
        }
        const from = { ...this.ghostPos() };
        const dock = this.dockEl()?.nativeElement;
        const dockRect = dock?.getBoundingClientRect();
        const originIndex = Math.max(0, drag.originOrder.indexOf(drag.id));
        const to = dockRect
            ? {
                  x: dockRect.left + PADDING + originIndex * (this.tileSize() + GAP),
                  y: dockRect.top + PADDING
              }
            : from;
        this.reorder(drag.originOrder);
        this.holding.set(true);
        this.endDragCommon();
        this.flyGhost(from, to, {
            fade: this.mode() !== 'ghost',
            exit: true,
            onDone: () => {
                this.ghost.set(null);
                this.activeId.set(null);
                this.holding.set(false);
            }
        });
        this.announcement.set('Перемещение отменено');
    }

    private flyGhost(
        from: { x: number; y: number },
        to: { x: number; y: number },
        options: { fade: boolean; exit: boolean; onDone: () => void }
    ): void {
        const element = this.ghostEl()?.nativeElement;
        if (!element || this.motion.reduced) {
            options.onDone();
            return;
        }
        this.flyActive = true;
        const run = ++this.ghostRun;
        const tokens = this.motion.tokens(this.host.nativeElement);
        const duration = tokens.durationXl;
        const easing = options.exit ? tokens.easingExit : tokens.easingNormal;
        this.motion.fly(element, from, to, { duration, easing, fade: options.fade }).then(() => {
            if (run !== this.ghostRun) return;
            this.flyActive = false;
            options.onDone();
        });
    }


    private endDragCommon(): void {
        this.detachListeners();
        this.pending = null;
        this.drag = null;
        this.dragging.set(false);
        this.indicatorSlot.set(null);
        this.host.nativeElement.classList.remove('dock-host--pressing');
        this.host.nativeElement.classList.remove('dock-host--dragging');
    }

    private finishPending(): void {
        this.pending = null;
        this.detachListeners();
        this.host.nativeElement.classList.remove('dock-host--pressing');
    }

    private finishImmediately(): void {
        this.detachListeners();
        this.drag = null;
        this.pending = null;
        this.flyActive = false;
        this.ghostRun++;
        this.dragging.set(false);
        this.holding.set(false);
        this.ghost.set(null);
        this.activeId.set(null);
        this.indicatorSlot.set(null);
        this.host.nativeElement.classList.remove('dock-host--pressing');
        this.host.nativeElement.classList.remove('dock-host--dragging');
    }

    private detachListeners(): void {
        this.touchDrag.stop();
        window.removeEventListener('pointermove', this.onPointerMove);
        window.removeEventListener('pointerup', this.onPointerUp);
        window.removeEventListener('pointercancel', this.onPointerCancel);
        window.removeEventListener('blur', this.onWindowBlur);
        window.removeEventListener('keydown', this.onKeydown, true);
    }
}
