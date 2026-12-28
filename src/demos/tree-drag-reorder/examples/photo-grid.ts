import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    DestroyRef,
    ElementRef,
    Injector,
    afterNextRender,
    afterRenderEffect,
    computed,
    inject,
    signal,
    viewChild
} from '@angular/core';

import { type DragCursor, dragCursor as dragCursorFor } from '../engine/cursors';
import { MotionService } from '../engine/motion';
import { TouchDrag } from '../engine/touch-drag';

interface Photo {
    id: string;
    alt: string;
}

const GAP = 8;
const COLUMNS = 3;
const PREVIEW_WIDTH = 120;
const PREVIEW_HEIGHT = 90;

const PHOTOS: readonly Photo[] = [
    { id: '1', alt: 'Фотография 1' },
    { id: '2', alt: 'Фотография 2' },
    { id: '3', alt: 'Фотография 3' },
    { id: '4', alt: 'Фотография 4' },
    { id: '5', alt: 'Фотография 5' }
];
const INITIAL_SELECTION = PHOTOS.slice(0, 2).map((photo) => photo.id);

interface PendingDrag {
    pointerId: number;
    x: number;
    y: number;
    id: string;
}

interface PhotoGhost {
    photo: Photo;
    backPhotoId: string | undefined;
    count: number;
}

interface DragSession {
    pointerId: number;
    primaryId: string;
    dragIds: string[];
    primaryOffset: number;
    selectAfterDrop: boolean;
    originOrder: string[];
    rest: string[];
    slot: number;
}

@Component({
    selector: 'app-photo-grid',
    templateUrl: './photo-grid.html',
    styleUrl: './photo-grid.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class.photo-host--dragging]': 'dragging()'
    }
})
export class PhotoGrid {
    protected readonly photos = PHOTOS;
    protected readonly order = signal<string[]>(PHOTOS.map((photo) => photo.id));
    protected readonly selectedIds = signal<ReadonlySet<string>>(new Set(INITIAL_SELECTION));
    protected readonly anchorId = signal<string | null>(INITIAL_SELECTION[0] ?? null);
    protected readonly focusedId = signal<string | null>(null);
    protected readonly placeholderIds = signal<ReadonlySet<string>>(new Set<string>());
    protected readonly dragging = signal(false);
    protected readonly ghost = signal<PhotoGhost | null>(null);
    protected readonly ghostPos = signal({ x: 0, y: 0 });
    protected readonly dragCursor = signal<DragCursor>('grabbing');
    readonly canUndo = signal(false);
    protected readonly announcement = signal('');
    protected readonly gridWidth = signal(0);

    protected readonly cardWidth = computed(() => {
        const width = this.gridWidth();
        return width > 0 ? (width - GAP * (COLUMNS - 1)) / COLUMNS : 0;
    });

    protected readonly cardHeight = computed(() => (this.cardWidth() * 3) / 4);

    protected readonly rows = computed(() => Math.ceil(this.photos.length / COLUMNS));

    protected readonly gridHeight = computed(
        () => this.rows() * this.cardHeight() + (this.rows() - 1) * GAP
    );

    protected readonly tiles = computed(() => {
        const width = this.cardWidth();
        const height = this.cardHeight();
        return this.order().map((id, index) => {
            const photo = this.photos.find((item) => item.id === id)!;
            const col = index % COLUMNS;
            const row = Math.floor(index / COLUMNS);
            return {
                ...photo,
                index,
                x: col * (width + GAP),
                y: row * (height + GAP),
                width,
                height
            };
        });
    });

    protected readonly tabbableId = computed(() => {
        const focused = this.focusedId();
        const order = this.order();
        if (focused && order.includes(focused)) return focused;
        return order[0] ?? null;
    });

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);
    private readonly cdr = inject(ChangeDetectorRef);
    private readonly motion = inject(MotionService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly touchDrag = new TouchDrag(this.host.nativeElement, this.destroyRef);
    private readonly gridEl = viewChild<ElementRef<HTMLElement>>('grid');
    private readonly ghostEl = viewChild<ElementRef<HTMLElement>>('ghostEl');

    private history: string[][] = [];
    private pending: PendingDrag | null = null;
    private drag: DragSession | null = null;
    private flyActive = false;
    private ghostRun = 0;
    private suppressClickUntil = 0;
    private resizeObserver: ResizeObserver | null = null;
    private readonly tileAnimations = new Map<string, Animation>();
    private lastTileIndexes = new Map<string, number>();

    constructor() {
        afterNextRender(() => {
            const element = this.gridEl()?.nativeElement;
            if (!element) return;
            this.gridWidth.set(element.getBoundingClientRect().width);
            if (typeof ResizeObserver !== 'undefined') {
                this.resizeObserver = new ResizeObserver((entries) => {
                    const width = entries[0]?.contentRect.width ?? 0;
                    if (width > 0) this.gridWidth.set(width);
                });
                this.resizeObserver.observe(element);
            }
        });
        // FLIP keeps grid reordering animated even when Angular moves tile DOM nodes.
        afterRenderEffect({
            earlyRead: () => {
                const tiles = this.tiles();
                const grid = this.gridEl()?.nativeElement;
                if (!grid) return null;
                const gridRect = grid.getBoundingClientRect();
                const elements = new Map<string, HTMLElement>();
                for (const element of grid.querySelectorAll<HTMLElement>('.photo-tile')) {
                    const id = element.dataset['photoId'];
                    if (id) elements.set(id, element);
                }
                const width = this.cardWidth();
                const height = this.cardHeight();
                const plan = tiles.map((tile) => {
                    const element = elements.get(tile.id) ?? null;
                    const running = this.tileAnimations.get(tile.id);
                    let from: { x: number; y: number } | null = null;
                    if (running && running.playState === 'running') {
                        from = element
                            ? {
                                  x: element.getBoundingClientRect().left - gridRect.left,
                                  y: element.getBoundingClientRect().top - gridRect.top
                              }
                            : null;
                    } else {
                        const previous = this.lastTileIndexes.get(tile.id);
                        if (previous !== undefined && previous !== tile.index) {
                            const col = previous % COLUMNS;
                            const row = Math.floor(previous / COLUMNS);
                            from = { x: col * (width + GAP), y: row * (height + GAP) };
                        }
                    }
                    return { id: tile.id, element, from, x: tile.x, y: tile.y };
                });
                const tokens = this.motion.reduced ? null : this.motion.tokens(this.host.nativeElement);
                return {
                    plan,
                    tokens,
                    nextIndexes: new Map(tiles.map((tile) => [tile.id, tile.index]))
                };
            },
            write: (state) => {
                const read = state();
                if (!read) return;
                const { plan, tokens, nextIndexes } = read;
                for (const item of plan) {
                    const running = this.tileAnimations.get(item.id);
                    if (running) {
                        running.cancel();
                        this.tileAnimations.delete(item.id);
                    }
                    if (!item.element || !item.from || !tokens) continue;
                    if (typeof item.element.animate !== 'function') continue;
                    if (Math.abs(item.from.x - item.x) < 0.5 && Math.abs(item.from.y - item.y) < 0.5) continue;
                    const animation = item.element.animate(
                        [
                            { transform: `translate(${item.from.x}px, ${item.from.y}px)` },
                            { transform: `translate(${item.x}px, ${item.y}px)` }
                        ],
                        { duration: tokens.durationXl, easing: tokens.easingNormal }
                    );
                    this.tileAnimations.set(item.id, animation);
                    animation.finished.then(
                        () => {
                            if (this.tileAnimations.get(item.id) === animation) {
                                this.tileAnimations.delete(item.id);
                            }
                        },
                        () => undefined
                    );
                }
                for (const [id, animation] of [...this.tileAnimations]) {
                    if (nextIndexes.has(id)) continue;
                    animation.cancel();
                    this.tileAnimations.delete(id);
                }
                this.lastTileIndexes = nextIndexes;
            }
        });
        if (typeof document !== 'undefined') {
            document.addEventListener('pointerdown', this.onDocumentPointerDown, true);
        }
        if (typeof window !== 'undefined') {
            window.addEventListener('keydown', this.onWindowKeydown, true);
        }
        this.destroyRef.onDestroy(() => {
            this.resizeObserver?.disconnect();
            if (typeof document !== 'undefined') {
                document.removeEventListener('pointerdown', this.onDocumentPointerDown, true);
            }
            if (typeof window !== 'undefined') {
                window.removeEventListener('keydown', this.onWindowKeydown, true);
            }
            for (const animation of this.tileAnimations.values()) animation.cancel();
            this.tileAnimations.clear();
            this.detachListeners();
        });
    }

    reset(): void {
        this.finishImmediately();
        this.order.set(this.photos.map((photo) => photo.id));
        this.placeholderIds.set(new Set());
        this.selectedIds.set(new Set(INITIAL_SELECTION));
        this.anchorId.set(INITIAL_SELECTION[0] ?? null);
        this.focusedId.set(null);
        this.history = [];
        this.canUndo.set(false);
        this.announcement.set('Сетка возвращена в исходный порядок');
    }

    undo(): void {
        if (this.drag) return;
        const previous = this.history.pop();
        if (!previous) return;
        this.finishImmediately();
        this.order.set([...previous]);
        this.canUndo.set(this.history.length > 0);
        this.announcement.set('Перемещение отменено');
    }

    protected isSelected(id: string): boolean {
        return this.selectedIds().has(id);
    }

    protected onTileFocus(photo: Photo): void {
        this.focusedId.set(photo.id);
    }

    protected onPhotoClick(event: MouseEvent, photo: Photo): void {
        if (this.dragging() || this.pending || performance.now() < this.suppressClickUntil) return;
        const order = this.order();
        const index = order.indexOf(photo.id);
        if (index < 0) return;

        if (event.shiftKey) {
            const anchor = this.anchorId();
            const anchorIndex = anchor ? order.indexOf(anchor) : -1;
            const from = anchorIndex >= 0 ? anchorIndex : index;
            const [start, end] = from <= index ? [from, index] : [index, from];
            this.selectedIds.set(new Set(order.slice(start, end + 1)));
            if (anchorIndex < 0) this.anchorId.set(photo.id);
            this.focusedId.set(photo.id);
            this.announceSelection();
            return;
        }

        if (event.metaKey || event.ctrlKey) {
            const next = new Set(this.selectedIds());
            if (next.has(photo.id)) next.delete(photo.id);
            else next.add(photo.id);
            this.selectedIds.set(next);
            this.anchorId.set(photo.id);
            this.focusedId.set(photo.id);
            this.announceSelection();
            return;
        }

        this.selectedIds.set(new Set([photo.id]));
        this.anchorId.set(photo.id);
        this.focusedId.set(photo.id);
        this.announceSelection();
    }

    protected onPhotoKeydown(event: KeyboardEvent, photo: Photo): void {
        if (this.drag || this.pending) return;
        const order = this.order();
        const index = order.indexOf(photo.id);
        if (index < 0) return;

        let nextIndex: number | null = null;
        switch (event.key) {
            case 'ArrowLeft':
                if (index % COLUMNS > 0) nextIndex = index - 1;
                break;
            case 'ArrowRight':
                if (index % COLUMNS < COLUMNS - 1 && index + 1 < order.length) nextIndex = index + 1;
                break;
            case 'ArrowUp':
                if (index - COLUMNS >= 0) nextIndex = index - COLUMNS;
                break;
            case 'ArrowDown':
                if (index + COLUMNS < order.length) nextIndex = index + COLUMNS;
                break;
            case 'Home':
                nextIndex = 0;
                break;
            case 'End':
                nextIndex = order.length - 1;
                break;
            default:
                return;
        }

        event.preventDefault();
        if (nextIndex === null || nextIndex === index) return;
        const targetId = order[nextIndex];
        this.focusedId.set(targetId);
        this.selectedIds.set(new Set([targetId]));
        this.anchorId.set(targetId);
        this.focusButton(targetId);
        const targetPhoto = this.photos.find((item) => item.id === targetId);
        if (targetPhoto) this.announcement.set(`Выбрано: ${targetPhoto.alt}`);
    }

    protected onPointerDown(event: PointerEvent, photo: Photo): void {
        if (event.pointerType === 'touch' || (event.button !== 0 && event.pointerType === 'mouse')) return;
        if (this.drag || this.pending || this.flyActive || this.touchDrag.tracking) return;
        this.pending = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, id: photo.id };
        this.host.nativeElement.classList.add('photo-host--pressing');
        window.addEventListener('pointermove', this.onPointerMove, { passive: false });
        window.addEventListener('pointerup', this.onPointerUp);
        window.addEventListener('pointercancel', this.onPointerCancel);
        window.addEventListener('blur', this.onWindowBlur);
    }

    protected onTouchStart(event: TouchEvent, photo: Photo): void {
        if (this.drag || this.pending || this.flyActive) return;

        this.touchDrag.start(event, {
            start: (origin, current) => this.beginDrag(
                { pointerId: origin.identifier, x: origin.clientX, y: origin.clientY, id: photo.id },
                current
            ),
            move: ({ clientX, clientY }) => this.moveDrag(clientX, clientY),
            drop: ({ clientX, clientY }) => this.complete(clientX, clientY),
            cancel: () => this.cancel()
        });
    }

    private readonly onDocumentPointerDown = (event: PointerEvent): void => {
        if (this.drag || this.pending) return;
        const target = event.target;
        const element = target instanceof Element ? target : null;
        if (element && this.host.nativeElement.contains(element) && element.closest('.photo-tile')) return;
        if (element?.closest('button, a, input, select, textarea, [role="button"]')) return;
        this.focusedId.set(null);
        this.clearSelection();
    };

    private readonly onWindowKeydown = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape') return;
        if (this.drag) {
            event.preventDefault();
            event.stopPropagation();
            this.cancel();
            return;
        }
        this.clearSelection();
    };

    private clearSelection(): void {
        this.anchorId.set(null);
        if (!this.selectedIds().size) return;
        this.selectedIds.set(new Set());
        this.announcement.set('Выделение снято');
    }

    private announceSelection(): void {
        const selected = this.selectedIds();
        if (selected.size === 0) {
            this.announcement.set('Выделение снято');
            return;
        }
        if (selected.size === 1) {
            const [id] = [...selected];
            const photo = this.photos.find((item) => item.id === id);
            this.announcement.set(photo ? `Выбрано: ${photo.alt}` : '');
            return;
        }
        this.announcement.set(`Выбрано фотографий: ${selected.size}`);
    }

    private readonly onPointerMove = (event: PointerEvent): void => {
        if (this.pending && !this.drag) {
            const pending = this.pending;
            if (event.pointerId !== pending.pointerId) return;
            if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < 4) return;
            this.pending = null;
            this.beginDrag(pending, event);
        }

        const drag = this.drag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        event.preventDefault();
        this.moveDrag(event.clientX, event.clientY);
    };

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

    private beginDrag(pending: PendingDrag, event: Pick<PointerEvent, 'clientX' | 'clientY'>): void {
        const originOrder = [...this.order()];
        const selected = this.selectedIds();
        const dragIds = selected.has(pending.id)
            ? originOrder.filter((id) => selected.has(id))
            : [pending.id];
        const primaryOffset = Math.max(0, dragIds.indexOf(pending.id));
        const rest = originOrder.filter((id) => !dragIds.includes(id));
        const drag: DragSession = {
            pointerId: pending.pointerId,
            primaryId: pending.id,
            dragIds,
            primaryOffset,
            selectAfterDrop: !selected.has(pending.id),
            originOrder,
            rest,
            slot: -1
        };
        this.drag = drag;
        this.dragging.set(true);
        this.placeholderIds.set(new Set(dragIds));
        const photo = this.photos.find((item) => item.id === pending.id) ?? null;
        const backPhotoId = dragIds.find((id) => id !== pending.id);
        this.ghost.set(photo ? { photo, backPhotoId, count: dragIds.length } : null);
        this.announcement.set('');
        this.host.nativeElement.classList.remove('photo-host--pressing');
        this.host.nativeElement.classList.add('photo-host--dragging');
        this.moveDrag(event.clientX, event.clientY);
    }

    private moveDrag(clientX: number, clientY: number): void {
        const drag = this.drag;
        if (!drag) return;
        this.ghostPos.set({ x: clientX - PREVIEW_WIDTH / 2, y: clientY - PREVIEW_HEIGHT / 2 });
        this.dragCursor.set(dragCursorFor(this.insideGrid(clientX, clientY)));
        this.applySlotFromPointer(drag, clientX, clientY);
    }

    private applySlotFromPointer(drag: DragSession, clientX: number, clientY: number): void {
        const grid = this.gridEl()?.nativeElement;
        if (!grid) return;
        const rect = grid.getBoundingClientRect();
        const width = this.cardWidth();
        const height = this.cardHeight();
        if (width <= 0) return;
        const col = Math.min(COLUMNS - 1, Math.max(0, Math.floor((clientX - rect.left) / (width + GAP))));
        const row = Math.max(0, Math.floor((clientY - rect.top) / (height + GAP)));
        const cell = Math.min(this.photos.length - 1, row * COLUMNS + col);
        const slot = Math.max(0, Math.min(drag.rest.length, cell - drag.primaryOffset));
        this.applySlot(drag, slot);
    }

    private applySlot(drag: DragSession, slot: number): void {
        if (slot === drag.slot) return;
        drag.slot = slot;
        if (slot < 0) return;
        const next = [...drag.rest];
        next.splice(slot, 0, ...drag.dragIds);
        if (next.join(',') !== this.order().join(',')) this.order.set(next);
        this.placeholderIds.set(new Set(drag.dragIds));
    }

    private insideGrid(clientX: number, clientY: number): boolean {
        const rect = this.gridEl()?.nativeElement.getBoundingClientRect();
        if (!rect) return true;
        return (
            clientX >= rect.left - 24 &&
            clientX <= rect.right + 24 &&
            clientY >= rect.top - 24 &&
            clientY <= rect.bottom + 24
        );
    }

    private complete(clientX: number, clientY: number): void {
        const drag = this.drag;
        if (!drag) return;
        const grid = this.gridEl()?.nativeElement;
        if (!this.insideGrid(clientX, clientY)) {
            this.cancel();
            return;
        }

        this.applySlotFromPointer(drag, clientX, clientY);
        const committed = [...this.order()];
        const unchanged = committed.join(',') === drag.originOrder.join(',');
        const from = { ...this.ghostPos() };
        const gridRect = grid?.getBoundingClientRect();
        const landingIndex = Math.max(0, committed.indexOf(drag.primaryId));
        const col = landingIndex % COLUMNS;
        const row = Math.floor(landingIndex / COLUMNS);
        const to = gridRect
            ? {
                  x: gridRect.left + col * (this.cardWidth() + GAP) + this.cardWidth() / 2 - PREVIEW_WIDTH / 2,
                  y: gridRect.top + row * (this.cardHeight() + GAP) + this.cardHeight() / 2 - PREVIEW_HEIGHT / 2
              }
            : from;

        if (!unchanged) {
            this.history.push([...drag.originOrder]);
            this.canUndo.set(true);
        }

        const primaryId = drag.primaryId;
        const count = drag.dragIds.length;
        const position = committed.indexOf(primaryId) + 1;
        this.endDragCommon(drag);
        // Commit selection on release so later input during the landing animation wins.
        if (drag.selectAfterDrop) {
            this.selectedIds.set(new Set([primaryId]));
            this.anchorId.set(primaryId);
        }
        this.announcement.set(
            count > 1
                ? `Перемещено фотографий: ${count}, позиция ${position}`
                : `Фотография ${primaryId}: позиция ${position}`
        );
        this.flyGhost(from, to, {
            fade: false,
            exit: false,
            onDone: () => this.finishLanding(primaryId)
        });
    }

    private cancel(): void {
        const drag = this.drag;
        if (!drag) {
            this.finishPending();
            return;
        }
        const from = { ...this.ghostPos() };
        const gridRect = this.gridEl()?.nativeElement.getBoundingClientRect();
        const originIndex = Math.max(0, drag.originOrder.indexOf(drag.primaryId));
        const col = originIndex % COLUMNS;
        const row = Math.floor(originIndex / COLUMNS);
        const to = gridRect
            ? {
                  x: gridRect.left + col * (this.cardWidth() + GAP) + this.cardWidth() / 2 - PREVIEW_WIDTH / 2,
                  y: gridRect.top + row * (this.cardHeight() + GAP) + this.cardHeight() / 2 - PREVIEW_HEIGHT / 2
              }
            : from;
        this.order.set([...drag.originOrder]);
        this.placeholderIds.set(new Set(drag.dragIds));
        this.cdr.detectChanges();
        this.endDragCommon(drag);
        this.flyGhost(from, to, {
            fade: true,
            exit: true,
            onDone: () => this.finishLanding(drag.primaryId)
        });
        this.announcement.set('Перемещение отменено');
    }

    private focusButton(id: string): void {
        this.host.nativeElement
            .querySelector<HTMLButtonElement>(`.photo-tile[data-photo-id="${id}"] .photo-tile__image`)
            ?.focus({ preventScroll: true });
    }

    private finishLanding(id: string): void {
        if (this.destroyRef.destroyed) return;
        this.placeholderIds.set(new Set());
        this.ghost.set(null);
        // Wait for the hidden tile to become focusable. Respect focus moved elsewhere during the animation.
        afterNextRender(() => {
            if (document.activeElement === document.body && this.focusedId() === id) this.focusButton(id);
        }, { injector: this.injector });
    }

    private flyGhost(
        from: { x: number; y: number },
        to: { x: number; y: number },
        options: { fade: boolean; exit: boolean; onDone: () => void }
    ): void {
        const element = this.ghostEl()?.nativeElement;
        if (!element || typeof element.animate !== 'function' || this.motion.reduced) {
            options.onDone();
            return;
        }
        this.flyActive = true;
        const run = ++this.ghostRun;
        const tokens = this.motion.tokens(this.host.nativeElement);
        const duration = tokens.durationXl;
        const easing = options.exit ? tokens.easingExit : tokens.easingNormal;
        // Landing scales the small card preview back to its grid card.
        const animation = element.animate(
            [
                { transform: `translate3d(${from.x}px, ${from.y}px, 0) scale(1)`, opacity: 1 },
                {
                    transform: `translate3d(${to.x}px, ${to.y}px, 0) scale(${this.cardWidth() / PREVIEW_WIDTH})`,
                    opacity: options.fade ? 0 : 1
                }
            ],
            { duration, easing, fill: 'forwards' }
        );
        animation.finished.then(
            () => {
                if (run !== this.ghostRun) return;
                this.flyActive = false;
                options.onDone();
            },
            () => {
                if (run !== this.ghostRun) return;
                this.flyActive = false;
                options.onDone();
            }
        );
    }

    private endDragCommon(drag: DragSession): void {
        this.detachListeners();
        this.focusedId.set(drag.primaryId);
        this.pending = null;
        this.drag = null;
        this.dragging.set(false);
        this.suppressClickUntil = performance.now() + 120;
        this.host.nativeElement.classList.remove('photo-host--pressing');
        this.host.nativeElement.classList.remove('photo-host--dragging');
    }

    private finishPending(): void {
        this.pending = null;
        this.detachListeners();
        this.host.nativeElement.classList.remove('photo-host--pressing');
    }

    private finishImmediately(): void {
        this.detachListeners();
        this.drag = null;
        this.pending = null;
        this.flyActive = false;
        this.ghostRun++;
        this.dragging.set(false);
        this.placeholderIds.set(new Set());
        this.ghost.set(null);
        this.host.nativeElement.classList.remove('photo-host--pressing');
        this.host.nativeElement.classList.remove('photo-host--dragging');
    }

    private detachListeners(): void {
        this.touchDrag.stop();
        window.removeEventListener('pointermove', this.onPointerMove);
        window.removeEventListener('pointerup', this.onPointerUp);
        window.removeEventListener('pointercancel', this.onPointerCancel);
        window.removeEventListener('blur', this.onWindowBlur);
    }
}
