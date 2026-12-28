import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    afterRenderEffect,
    computed,
    effect,
    inject,
    input,
    linkedSignal,
    signal,
    viewChild
} from '@angular/core';
import { KbqPseudoCheckbox } from '@koobiq/components/core';
import { KbqIconModule } from '@koobiq/components/icon';

import {
    type DropTarget,
    type InsideDropPosition,
    type TreeNode,
    type VisibleRow,
    applyIndicatorDrop,
    clampDepth,
    cloneNodes,
    collectChecked,
    extractNodes,
    findNode,
    insertAtFlatSlot,
    liveInsertionParent,
    movingRoots,
    pathTo,
    pluralItems,
    resolveIndicatorTarget,
    subtreeEnd,
    visibleRows,
    visibleSubtreeIds
} from '../models/tree-model';
import { type DragCursor, dragCursor as dragCursorFor, rowCursor as rowCursorFor } from './cursors';
import { MotionService } from './motion';
import { TouchDrag } from './touch-drag';

const ROW_HEIGHT = 32;
const DISCLOSURE_INSET = 12;
const DISCLOSURE_WIDTH = 16;
const NESTED_ROW_INSET = 2;
const DRAG_THRESHOLD = 4;
const AUTO_EXPAND_DELAY = 500;
const AUTO_SCROLL_EDGE = 40;
const AUTO_SCROLL_MAX_SPEED = 640;
let nextMoveId = 0;

interface UndoEntry {
    id: number;
    tree: TreeNode[];
}

interface GhostChip {
    kind: 'chip';
    label: string;
    count: number;
    countLabel: string;
}

interface GhostRow {
    kind: 'row';
    label: string;
    rows: readonly VisibleRow[];
    depth: number;
    width: number;
    primaryRowOffset: number;
    primaryDepthOffset: number;
    count: number;
}

type Ghost = GhostChip | GhostRow;

interface PendingDrag {
    pointerId: number;
    x: number;
    y: number;
    row: VisibleRow;
}

type ViewportBounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

interface ClippingAncestor {
    element: HTMLElement;
    clipX: boolean;
    clipY: boolean;
}

function clippingAncestors(viewport: HTMLElement): ClippingAncestor[] {
    const ancestors: ClippingAncestor[] = [];
    for (let element = viewport.parentElement; element; element = element.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(element);
        const clipX = !!overflowX && overflowX !== 'visible';
        const clipY = !!overflowY && overflowY !== 'visible';
        if (clipX || clipY) ancestors.push({ element, clipX, clipY });
    }
    return ancestors;
}

function visibleBounds(viewport: HTMLElement, ancestors: ClippingAncestor[]): ViewportBounds {
    const rect = viewport.getBoundingClientRect();
    let left = Math.max(0, rect.left);
    let right = Math.min(window.innerWidth, rect.right);
    let top = Math.max(0, rect.top);
    let bottom = Math.min(window.innerHeight, rect.bottom);
    for (const { element, clipX, clipY } of ancestors) {
        const bounds = element.getBoundingClientRect();
        if (clipX) {
            left = Math.max(left, bounds.left);
            right = Math.min(right, bounds.right);
        }
        if (clipY) {
            top = Math.max(top, bounds.top);
            bottom = Math.min(bottom, bounds.bottom);
        }
    }
    return { left, right, top, bottom };
}

interface DragSession {
    pointerId: number;
    mode: 'indicator' | 'live';
    startX: number;
    primaryId: string;
    originPrimarySlot: number;
    startDepth: number;
    primarySlotOffset: number;
    primaryDepthOffset: number;
    originScrollTop: number;
    clippingAncestors: ClippingAncestor[];
    originTree: TreeNode[];
    movingRootIds: Set<string>;
    movingNodes: TreeNode[];
    restTree: TreeNode[];
    restRows: VisibleRow[];
    grabOffsetY: number;
    contentLeft: number;
    contentWidth: number;
    lastX: number;
    lastY: number;
    lastSlot: number | null;
    lastDepth: number | null;
    autoExpandId: string | null;
    autoExpandTimer: number | null;
    scrollRaf: number | null;
    scrollSpeed: number;
    scrollLast: number;
}

@Component({
    selector: 'app-tree-list',
    imports: [KbqIconModule, KbqPseudoCheckbox],
    templateUrl: './tree-list.html',
    styleUrl: './tree-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class.tree-host--dragging]': 'dragging()',
        '[class.tree-host--invalid]': 'dropTarget()?.invalid === true',
        '[class.tree-host--live]': 'mode() === "live"',
        '[class.tree-host--flat]': '!showDisclosure()',
        '[class.tree-host--row-pointer]': 'rowCursorMode() === "pointer"',
        '[class.tree-host--row-move]': 'rowCursorMode() === "move"'
    }
})
export class TreeList {
    readonly nodes = input.required<TreeNode[]>();
    readonly mode = input<'indicator' | 'live'>('indicator');
    readonly highlightDropZones = input(false);
    readonly showDisclosure = input(true);
    readonly indent = input(12);
    readonly dragHandle = input(false);
    readonly checkboxes = input(false);
    readonly selectable = input(true);
    readonly allowLeafContainer = input(false);
    readonly insideDropPosition = input<InsideDropPosition>('first');
    readonly autoScroll = input(false);
    readonly maxHeight = input<number | null>(null);
    readonly scrollContainer = input<HTMLElement | null>(null);
    readonly ariaLabel = input('Дерево');

    protected readonly rowHeight = ROW_HEIGHT;

    protected readonly tree = linkedSignal<TreeNode[]>(() => cloneNodes(this.nodes()));

    protected readonly checkedIds = linkedSignal<ReadonlySet<string>>(() => collectChecked(this.nodes()));

    protected readonly visible = computed(() => visibleRows(this.tree()));
    protected readonly selectedId = signal<string | null>(null);
    protected readonly activeId = signal<string | null>(null);
    protected readonly dragging = signal(false);
    protected readonly dropTarget = signal<DropTarget | null>(null);
    protected readonly dropSubtree = computed(() => {
        if (!this.highlightDropZones()) return null;

        const target = this.dropTarget();
        if (target?.op !== 'inside') return null;

        const rows = this.visible();
        const root = rows.find((row) => row.id === target.targetId);
        if (!root) return null;

        return {
            top: root.slot * ROW_HEIGHT,
            left: root.depth * this.indent(),
            height: (subtreeEnd(rows, root.slot) - root.slot) * ROW_HEIGHT
        };
    });
    protected readonly sourceIds = signal<ReadonlySet<string>>(new Set<string>());
    protected readonly placeholderIds = signal<ReadonlySet<string>>(new Set<string>());
    protected readonly ghost = signal<Ghost | null>(null);
    protected readonly ghostPos = signal({ x: 0, y: 0 });
    protected readonly dragCursor = signal<DragCursor>('grabbing');
    protected readonly rowCursorMode = computed(() => rowCursorFor(this.selectable(), this.dragHandle()));
    protected readonly announcement = signal('');
    private readonly undoMoveId = signal<number | null>(null);
    readonly lastUndoMoveId = this.undoMoveId.asReadonly();
    readonly canUndo = computed(() => this.lastUndoMoveId() !== null);

    protected readonly tabbableId = computed(() => {
        const rows = this.visible();
        const active = this.activeId();
        if (active && rows.some((row) => row.id === active)) return active;
        return rows[0]?.id ?? null;
    });

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly motion = inject(MotionService);

    private readonly viewportEl = viewChild<ElementRef<HTMLElement>>('viewport');
    private readonly contentEl = viewChild<ElementRef<HTMLElement>>('content');
    private readonly ghostEl = viewChild<ElementRef<HTMLElement>>('ghostEl');

    private history: UndoEntry[] = [];
    private pending: PendingDrag | null = null;
    private drag: DragSession | null = null;
    private flyActive = false;
    private ghostRun = 0;
    private suppressClickUntil = 0;
    private readonly destroyRef = inject(DestroyRef);
    private readonly touchDrag = new TouchDrag(this.host.nativeElement, this.destroyRef);
    private readonly rowAnimations = new Map<string, Animation>();
    private lastRowSlots = new Map<string, number>();

    constructor() {
        effect(() => {
            // The parent supplied a new tree: drop history from the previous one.
            this.nodes();
            this.history = [];
            this.undoMoveId.set(null);
        });
        // Let Angular apply the new order and start FLIP in the same render. A local
        // detectChanges() can expose the final transforms before afterRenderEffect runs.
        afterRenderEffect({
            earlyRead: () => {
                const rows = this.visible();
                const content = this.contentEl()?.nativeElement;
                if (!content) return null;
                const nextSlots = new Map(rows.map((row) => [row.id, row.slot]));
                const placeholders = this.placeholderIds();
                const reduced = this.motion.reduced;
                const plan: { id: string; element: HTMLElement; from: number; to: number }[] = [];
                let contentTop: number | undefined;
                if (!reduced && this.lastRowSlots.size) {
                    for (const element of content.querySelectorAll<HTMLElement>('.tree-row')) {
                        const id = element.dataset['rowId'];
                        // Only the ghost moves while its real row is hidden. It must land
                        // on a stationary row even if the pointer was released immediately.
                        if (!id || placeholders.has(id)) continue;
                        const slot = nextSlots.get(id);
                        const previous = this.lastRowSlots.get(id);
                        if (slot === undefined || previous === undefined || previous === slot) continue;
                        let from = previous * ROW_HEIGHT;
                        if (this.rowAnimations.get(id)?.playState === 'running') {
                            contentTop ??= content.getBoundingClientRect().top;
                            from = element.getBoundingClientRect().top - contentTop;
                        }
                        plan.push({ id, element, from, to: slot * ROW_HEIGHT });
                    }
                }
                const tokens = plan.length ? this.motion.tokens(this.host.nativeElement) : null;
                return { plan, tokens, nextSlots, placeholders, reduced };
            },
            write: (state) => {
                const read = state();
                if (!read) return;
                const { plan, tokens, nextSlots, placeholders, reduced } = read;
                for (const [id, animation] of this.rowAnimations) {
                    // A nearby row can change slots again without changing this destination.
                    if (!reduced && !placeholders.has(id) && nextSlots.get(id) === this.lastRowSlots.get(id)) continue;
                    animation.cancel();
                    this.rowAnimations.delete(id);
                }
                this.lastRowSlots = nextSlots;
                if (!tokens) return;
                for (const item of plan) {
                    if (typeof item.element.animate !== 'function') continue;
                    if (Math.abs(item.from - item.to) < 0.5) continue;
                    const animation = item.element.animate(
                        [
                            { transform: `translateY(${item.from}px)` },
                            { transform: `translateY(${item.to}px)` }
                        ],
                        { duration: tokens.durationXl, easing: tokens.easingNormal }
                    );
                    this.rowAnimations.set(item.id, animation);
                    animation.finished.then(
                        () => {
                            if (this.rowAnimations.get(item.id) === animation) {
                                this.rowAnimations.delete(item.id);
                            }
                        },
                        () => undefined
                    );
                }
            }
        });
        this.destroyRef.onDestroy(() => {
            for (const animation of this.rowAnimations.values()) animation.cancel();
            this.rowAnimations.clear();
            this.finishWithoutAnimation();
        });
    }

    reset(): void {
        this.finishWithoutAnimation();
        const initial = cloneNodes(this.nodes());
        this.tree.set(initial);
        this.checkedIds.set(collectChecked(initial));
        this.selectedId.set(null);
        this.activeId.set(null);
        const viewport = this.scrollElement();
        if (viewport) viewport.scrollTop = 0;
        this.history = [];
        this.undoMoveId.set(null);
        this.announcement.set('Пример сброшен');
    }

    undo(): void {
        if (this.drag) return;
        const previous = this.history.pop();
        if (!previous) return;
        this.finishWithoutAnimation();
        this.tree.set(cloneNodes(previous.tree));
        this.undoMoveId.set(this.history.at(-1)?.id ?? null);
        this.announcement.set('Перемещение отменено');
        const rows = this.visible();
        if (rows.length && !rows.some((row) => row.id === this.activeId())) {
            this.activeId.set(rows[0].id);
        }
    }

    /** Current tree snapshot, used by the demo page and by tests. */
    currentTree(): TreeNode[] {
        return cloneNodes(this.tree());
    }

    protected indicatorLeft(depth: number): number {
        if (!this.showDisclosure()) return 0;
        return DISCLOSURE_INSET + this.contentIndent(depth);
    }

    protected contentIndent(depth: number): number {
        // KbqTreeNodePadding compensates for the 2px row border at the root level only.
        return depth > 0 ? depth * this.indent() + NESTED_ROW_INSET : 0;
    }

    protected isSelected(row: VisibleRow): boolean {
        return this.selectedId() === row.id;
    }

    protected isPreviewParent(row: VisibleRow): boolean {
        return (
            row.hasChildren &&
            this.dragging() &&
            this.drag?.mode === 'live' &&
            findNode(this.drag.originTree, row.id)?.children.length === 0
        );
    }

    protected isInsideTarget(row: VisibleRow): boolean {
        const target = this.dropTarget();
        return !!target && target.op === 'inside' && !target.invalid && target.targetId === row.id;
    }

    protected isCollapsedInsideTarget(row: VisibleRow): boolean {
        const target = this.dropTarget();
        return (
            !!target &&
            target.op === 'inside' &&
            !target.invalid &&
            target.targetId === row.id &&
            target.expand === row.id
        );
    }

    protected isInvalidTarget(row: VisibleRow): boolean {
        const target = this.dropTarget();
        return !!target && target.invalid && target.targetId === row.id;
    }

    protected isLeafConversion(row: VisibleRow): boolean {
        const target = this.dropTarget();
        return !!target && !target.invalid && !!target.convertLeaf && target.targetId === row.id;
    }

    protected toggleRow(event: Event, row: VisibleRow): void {
        event.preventDefault();
        event.stopPropagation();
        this.focusRow(row.id);
        this.toggleCollapsed(row.id);
    }

    protected toggleChecked(event: Event, row: VisibleRow): void {
        event.preventDefault();
        event.stopPropagation();
        this.focusRow(row.id);
        const next = new Set(this.checkedIds());
        if (next.has(row.id)) next.delete(row.id);
        else next.add(row.id);
        this.checkedIds.set(next);
        this.selectedId.set(row.id);
    }

    protected onRowClick(event: MouseEvent, row: VisibleRow): void {
        const target = event.target as HTMLElement | null;
        if (target?.closest('button')) return;
        if (this.dragging() || this.pending || performance.now() < this.suppressClickUntil) return;
        this.activeId.set(row.id);
        if (!this.selectable()) return;
        this.selectedId.set(row.id);
    }

    protected onKeydown(event: KeyboardEvent): void {
        if (this.drag || event.altKey || event.metaKey || event.ctrlKey) return;
        const target = event.target as HTMLElement | null;
        const rowEl = target?.closest<HTMLElement>('.tree-row');
        const rows = this.visible();
        if (!rowEl || rows.length === 0) return;
        const id = rowEl.dataset['rowId'];
        if (!id) return;
        const row = rows.find((item) => item.id === id);
        if (!row) return;

        const focusRowId = (nextId: string) => {
            this.focusRow(nextId, false);
        };

        switch (event.key) {
            case 'ArrowDown':
                if (target?.closest('button')) return;
                event.preventDefault();
                focusRowId(rows[Math.min(rows.length - 1, row.slot + 1)].id);
                break;
            case 'ArrowUp':
                if (target?.closest('button')) return;
                event.preventDefault();
                focusRowId(rows[Math.max(0, row.slot - 1)].id);
                break;
            case 'Home':
                event.preventDefault();
                focusRowId(rows[0].id);
                break;
            case 'End':
                event.preventDefault();
                focusRowId(rows[rows.length - 1].id);
                break;
            case 'ArrowRight':
                if (row.hasChildren) {
                    event.preventDefault();
                    if (row.collapsed) this.toggleCollapsed(row.id);
                    else focusRowId(rows[row.slot + 1].id);
                }
                break;
            case 'ArrowLeft':
                if (row.hasChildren && !row.collapsed) {
                    event.preventDefault();
                    this.toggleCollapsed(row.id);
                } else if (row.parentId) {
                    event.preventDefault();
                    focusRowId(row.parentId);
                }
                break;
            case ' ':
                if (target?.closest('button')) return;
                event.preventDefault();
                if (this.checkboxes()) {
                    this.toggleChecked(event, row);
                } else if (this.selectable()) {
                    this.selectedId.set(row.id);
                }
                break;
            case 'Enter':
                if (target?.closest('button')) return;
                event.preventDefault();
                if (row.hasChildren) this.toggleCollapsed(row.id);
                else if (this.selectable()) this.selectedId.set(row.id);
                break;
            default:
                break;
        }
    }

    protected onPointerDown(event: PointerEvent, row: VisibleRow): void {
        if (event.pointerType === 'touch' || (event.button !== 0 && event.pointerType === 'mouse')) return;
        if (this.drag || this.pending || this.flyActive || this.touchDrag.tracking) return;
        if (row.node.draggable === false) return;

        const target = event.target as HTMLElement | null;
        if (!target) return;

        const handle = target.closest<HTMLElement>('[data-drag-handle]');
        if (this.dragHandle()) {
            if (!handle) return;
        } else if (target.closest('[data-no-drag], button, a, input')) {
            return;
        }

        const rowEl = target.closest<HTMLElement>('.tree-row');
        if (!rowEl) return;

        this.pending = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            row
        };
        this.host.nativeElement.classList.add('tree-host--pressing');
        window.addEventListener('pointermove', this.onWindowPointerMove, { passive: false });
        window.addEventListener('pointerup', this.onWindowPointerUp);
        window.addEventListener('pointercancel', this.onWindowPointerCancel);
        window.addEventListener('blur', this.onWindowBlur);
    }

    protected onTouchStart(event: TouchEvent, row: VisibleRow): void {
        if (this.drag || this.pending || this.flyActive || row.node.draggable === false) return;
        if ((event.target as Element | null)?.closest('[data-no-drag], button, a, input')) return;

        this.touchDrag.start(event, {
            start: (origin, current) => {
                this.beginDrag(
                    { pointerId: origin.identifier, x: origin.clientX, y: origin.clientY, row },
                    current
                );
                if (this.drag) this.updateDrag(this.drag, current.clientX, current.clientY);
            },
            move: ({ clientX, clientY }) => {
                if (this.drag) this.updateDrag(this.drag, clientX, clientY);
            },
            drop: ({ clientX, clientY }) => this.completeDrag(clientX, clientY),
            cancel: () => this.cancelDrag(true)
        });
    }

    private readonly onWindowPointerMove = (event: PointerEvent): void => {
        if (this.pending && !this.drag) {
            const pending = this.pending;
            if (event.pointerId !== pending.pointerId) return;
            if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < DRAG_THRESHOLD) return;
            this.pending = null;
            this.beginDrag(pending, event);
        }

        const drag = this.drag;
        if (!drag || event.pointerId !== drag.pointerId) return;

        event.preventDefault();
        this.updateDrag(drag, event.clientX, event.clientY);
    };

    private readonly onWindowBlur = (): void => this.cancelDrag(false);

    private readonly onScroll = (event: Event): void => {
        const drag = this.drag;
        if (!drag) return;
        if (event.target instanceof Element && !event.target.contains(this.contentEl()?.nativeElement ?? null)) return;
        this.updateDrag(drag, drag.lastX, drag.lastY);
    };

    protected onDragWheel(event: WheelEvent): void {
        const drag = this.drag;
        const viewport = this.scrollElement();
        if (!drag || !viewport || !this.autoScroll() || event.ctrlKey) return;
        if (!this.containsPointer(visibleBounds(viewport, drag.clippingAncestors), event.clientX, event.clientY)) return;

        event.preventDefault();
        const unit = event.deltaMode === 1 ? ROW_HEIGHT : event.deltaMode === 2 ? viewport.clientHeight : 1;
        viewport.scrollTop += event.deltaY * unit;
        this.updateDrag(drag, event.clientX, event.clientY);
    }

    private containsPointer(rect: ViewportBounds, x: number, y: number): boolean {
        return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    }

    private updateDrag(drag: DragSession, x: number, y: number): boolean {
        drag.lastX = x;
        drag.lastY = y;
        const viewport = this.scrollElement();
        const content = this.contentEl()?.nativeElement;
        if (!viewport || !content) return false;

        const viewportRect = visibleBounds(viewport, drag.clippingAncestors);
        const contentRect = content.getBoundingClientRect();
        const inside = this.containsPointer(viewportRect, x, y) && x >= contentRect.left && x <= contentRect.right;
        if (inside) {
            this.refreshTarget(drag, x, y, contentRect);
            this.syncAutoScroll(drag, y, viewport, viewportRect);
        } else {
            this.stopAutoScroll(drag);
            this.setDropTarget(null);
            this.updateDragCursor(false);
        }
        this.updateGhostPosition(drag, x, y, contentRect, viewportRect);
        return inside && this.dragCursor() !== 'no-drop';
    }

    private readonly onWindowPointerUp = (event: PointerEvent): void => {
        if (this.pending && event.pointerId === this.pending.pointerId) {
            this.finishPending();
            return;
        }

        const drag = this.drag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        this.completeDrag(event.clientX, event.clientY);
    };

    private readonly onWindowPointerCancel = (event: PointerEvent): void => {
        if (this.pending && event.pointerId === this.pending.pointerId) {
            this.finishPending();
            return;
        }
        if (this.drag && event.pointerId === this.drag.pointerId) {
            this.cancelDrag(true);
        }
    };

    private readonly onWindowKeydown = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || !this.drag) return;
        event.preventDefault();
        event.stopPropagation();
        this.cancelDrag(true);
    };

    private beginDrag(pending: PendingDrag, event: Pick<PointerEvent, 'clientX' | 'clientY'>): void {
        const rows = this.visible();
        const tree = cloneNodes(this.tree());
        const roots = movingRoots(tree, this.checkedIds(), pending.row.id);
        const { rest, moving } = extractNodes(tree, roots);
        const restRows = visibleRows(rest);

        const viewport = this.scrollElement();
        const content = this.contentEl()?.nativeElement;
        if (!viewport || !content) {
            this.finishPending();
            return;
        }

        const contentRect = content.getBoundingClientRect();
        const rowTop = contentRect.top + pending.row.slot * ROW_HEIGHT;
        const grabOffsetY = pending.y - rowTop;

        const drag: DragSession = {
            pointerId: pending.pointerId,
            mode: this.mode(),
            startX: pending.x,
            primaryId: pending.row.id,
            originPrimarySlot: pending.row.slot,
            startDepth: pending.row.depth,
            primarySlotOffset: 0,
            primaryDepthOffset: 0,
            originScrollTop: viewport.scrollTop,
            clippingAncestors: clippingAncestors(viewport),
            originTree: tree,
            movingRootIds: roots,
            movingNodes: moving,
            restTree: rest,
            restRows,
            grabOffsetY,
            contentLeft: contentRect.left,
            contentWidth: contentRect.width,
            lastX: event.clientX,
            lastY: event.clientY,
            lastSlot: null,
            lastDepth: null,
            autoExpandId: null,
            autoExpandTimer: null,
            scrollRaf: null,
            scrollSpeed: 0,
            scrollLast: 0
        };

        this.drag = drag;
        this.dragging.set(true);
        this.dropTarget.set(null);
        this.updateDragCursor(true);
        this.announcement.set('');

        window.addEventListener('keydown', this.onWindowKeydown, true);
        window.addEventListener('scroll', this.onScroll, true);

        if (drag.mode === 'live') {
            const placeholders = visibleSubtreeIds(rows, roots);
            const rootId = pathTo(tree, pending.row.id)?.find((id) => roots.has(id)) ?? pending.row.id;
            const root = rows.find((row) => row.id === rootId) ?? pending.row;
            const initialDepth = this.showDisclosure() ? root.depth : 0;
            const primaryDepth = this.showDisclosure() ? pending.row.depth : 0;
            drag.startDepth = initialDepth;
            drag.primarySlotOffset = visibleRows(moving).find((row) => row.id === pending.row.id)?.slot ?? 0;
            drag.primaryDepthOffset = primaryDepth - initialDepth;

            this.placeholderIds.set(placeholders);
            this.sourceIds.set(new Set());
            const ghostRows = roots.size === 1 ? rows.slice(root.slot, subtreeEnd(rows, root.slot)) : [pending.row];
            const firstRow = ghostRows[0];
            const depth = this.showDisclosure() ? firstRow.depth : 0;
            this.ghost.set({
                kind: 'row',
                label: pending.row.label,
                rows: ghostRows,
                depth,
                primaryRowOffset: pending.row.slot - firstRow.slot,
                primaryDepthOffset: primaryDepth - depth,
                count: moving.length,
                width: Math.max(0, drag.contentWidth - this.contentIndent(depth))
            });
        } else {
            this.sourceIds.set(visibleSubtreeIds(rows, roots));
            this.placeholderIds.set(new Set());
            this.ghost.set({
                kind: 'chip',
                label: pending.row.label,
                count: moving.length,
                countLabel: pluralItems(moving.length)
            });
        }

        this.host.nativeElement.classList.remove('tree-host--pressing');
        this.host.nativeElement.classList.add('tree-host--dragging');
    }

    private updateGhostPosition(
        drag: DragSession,
        clientX: number,
        clientY: number,
        contentRect: DOMRect,
        viewportRect: ViewportBounds
    ): void {
        if (drag.mode === 'live') {
            drag.contentLeft = contentRect.left;
            drag.contentWidth = contentRect.width;
            const top = clientY - drag.grabOffsetY;
            const current = this.ghost();
            if (current?.kind !== 'row') return;
            const shift = this.showDisclosure() ? this.contentIndent(current.depth) : 0;
            const width = Math.max(0, drag.contentWidth - shift);
            this.ghostPos.set({
                x: drag.contentLeft + shift,
                y: Math.max(viewportRect.top - 4, top) - current.primaryRowOffset * ROW_HEIGHT
            });
            if (current.width !== width) {
                this.ghost.set({ ...current, width });
            }
        } else {
            this.ghostPos.set({ x: clientX + 8, y: clientY + 12 });
        }
    }

    private refreshTarget(drag: DragSession, clientX: number, clientY: number, contentRect: DOMRect): void {
        if (drag.mode === 'live') {
            const primarySlot = Math.round((clientY - contentRect.top - drag.grabOffsetY) / ROW_HEIGHT);
            this.updateDragCursor(this.refreshLiveTarget(drag, clientX, primarySlot));
            return;
        }

        const rows = this.visible();
        if (rows.length === 0) {
            this.setDropTarget(null);
            this.updateDragCursor(false);
            return;
        }

        const yContent = clientY - contentRect.top;
        const totalHeight = rows.length * ROW_HEIGHT;
        let slotIndex = Math.floor(Math.max(0, Math.min(totalHeight - 0.01, yContent)) / ROW_HEIGHT);
        slotIndex = Math.min(rows.length - 1, Math.max(0, slotIndex));

        // Hovering the disclosure arrow expands a collapsed container immediately.
        if (this.showDisclosure() && this.expandOnDisclosure(clientX, yContent, rows, contentRect)) {
            const refreshed = this.visible();
            const nextRows = refreshed.length ? refreshed : rows;
            slotIndex = Math.min(nextRows.length - 1, Math.max(0, Math.floor(yContent / ROW_HEIGHT)));
            const row = nextRows[slotIndex];
            const yWithin = Math.max(0, Math.min(ROW_HEIGHT - 0.01, yContent - row.slot * ROW_HEIGHT));
            this.applyIndicatorTarget(drag, nextRows, row, yWithin);
            return;
        }

        const row = rows[slotIndex];
        const yWithin = Math.max(0, Math.min(ROW_HEIGHT - 0.01, yContent - row.slot * ROW_HEIGHT));
        this.applyIndicatorTarget(drag, rows, row, yWithin);
    }

    private applyIndicatorTarget(drag: DragSession, rows: VisibleRow[], row: VisibleRow, yWithin: number): void {
        const target = resolveIndicatorTarget(rows, drag.movingRootIds, row.id, yWithin, {
            allowLeafContainer: this.allowLeafContainer(),
            rowHeight: ROW_HEIGHT
        });

        if (!target || (!target.invalid && this.isUnchangedIndicatorDrop(drag, target))) {
            this.setDropTarget(null);
            this.updateDragCursor(true);
            return;
        }

        this.setDropTarget(target);
        this.updateDragCursor(!target.invalid);

        if (target.expand && !target.invalid) {
            if (drag.autoExpandId !== target.expand) {
                this.clearAutoExpand(drag);
                drag.autoExpandId = target.expand;
                drag.autoExpandTimer = window.setTimeout(() => {
                    if (!this.drag || this.drag !== drag) return;
                    drag.autoExpandTimer = null;
                    const id = drag.autoExpandId;
                    drag.autoExpandId = null;
                    if (id) this.expandNode(id);
                }, AUTO_EXPAND_DELAY);
            }
        }
    }

    private isUnchangedIndicatorDrop(drag: DragSession, target: DropTarget): boolean {
        return JSON.stringify(this.indicatorDropResult(drag, target)) === JSON.stringify(this.tree());
    }

    private indicatorDropResult(drag: DragSession, target: DropTarget): TreeNode[] {
        return applyIndicatorDrop(
            this.tree(), drag.movingRootIds, target, this.allowLeafContainer(), this.insideDropPosition()
        );
    }

    private expandOnDisclosure(clientX: number, yContent: number, rows: VisibleRow[], contentRect: DOMRect): boolean {
        for (const row of rows) {
            if (!row.collapsed || !row.hasChildren) continue;
            const top = row.slot * ROW_HEIGHT;
            if (yContent < top || yContent >= top + ROW_HEIGHT) continue;
            const left = contentRect.left + this.indicatorLeft(row.depth);
            if (clientX >= left && clientX <= left + DISCLOSURE_WIDTH) {
                this.expandNode(row.id);
                return true;
            }
        }

        return false;
    }

    private refreshLiveTarget(drag: DragSession, clientX: number, primarySlot: number): boolean {
        const requestedDepth = this.showDisclosure()
            ? drag.startDepth + Math.round((clientX - drag.startX) / this.indent())
            : 0;
        const slot = Math.min(drag.restRows.length, Math.max(0, primarySlot - drag.primarySlotOffset));
        const depth = this.showDisclosure() ? clampDepth(drag.restRows, slot, requestedDepth) : 0;
        // Keep scattered or hidden selections in place until the grabbed row actually changes slot or depth.
        if (
            drag.lastSlot === null &&
            primarySlot === drag.originPrimarySlot &&
            (requestedDepth === drag.startDepth || depth === drag.startDepth)
        ) {
            this.setDropTarget(null);
            return true;
        }

        const parent = liveInsertionParent(drag.restRows, slot, depth);
        if (parent && (parent.node.blockInside || parent.node.blockDrop)) {
            this.setDropTarget({ op: 'inside', targetId: parent.id, slot, depth, invalid: true, reason: 'blocked' });
            return false;
        }

        this.setDropTarget(null);
        if (drag.lastSlot === slot && drag.lastDepth === depth) return true;

        drag.lastSlot = slot;
        drag.lastDepth = depth;

        // Keep the new children available for subsequent hit tests, without changing the undo snapshot.
        const above = drag.restRows[slot - 1];
        if (above?.collapsed && above.hasChildren && depth > above.depth) {
            above.node.collapsed = false;
            drag.restRows = visibleRows(drag.restTree);
        }

        const previewTree = insertAtFlatSlot(drag.restTree, drag.restRows, drag.movingNodes, slot, depth);
        this.tree.set(previewTree);
        this.placeholderIds.set(
            visibleSubtreeIds(visibleRows(previewTree), new Set(drag.movingNodes.map((node) => node.id)))
        );

        const ghost = this.ghost();
        if (ghost?.kind === 'row') {
            const ghostDepth = depth + drag.primaryDepthOffset - ghost.primaryDepthOffset;
            if (ghost.depth !== ghostDepth) this.ghost.set({ ...ghost, depth: ghostDepth });
        }

        this.announcement.set('');
        return true;
    }

    private updateDragCursor(validZone: boolean): void {
        this.dragCursor.set(dragCursorFor(validZone));
    }

    private setDropTarget(target: DropTarget | null): void {
        if (!target?.expand) this.clearAutoExpand(this.drag);
        const current = this.dropTarget();
        if (!current && !target) return;
        if (
            current &&
            target &&
            current.op === target.op &&
            current.targetId === target.targetId &&
            current.invalid === target.invalid &&
            current.slot === target.slot &&
            current.depth === target.depth &&
            current.expand === target.expand &&
            current.convertLeaf === target.convertLeaf
        ) {
            return;
        }
        this.dropTarget.set(target);
    }

    private expandNode(id: string): void {
        const next = cloneNodes(this.tree());
        const node = findNode(next, id);
        if (!node || !node.collapsed) return;
        node.collapsed = false;
        this.tree.set(next);
        this.clearAutoExpand(this.drag);
        // Re-evaluate the target at the same pointer position after the rows appear.
        const drag = this.drag;
        if (drag?.mode === 'indicator') this.updateDrag(drag, drag.lastX, drag.lastY);
    }

    private toggleCollapsed(id: string): void {
        const next = cloneNodes(this.tree());
        const node = findNode(next, id);
        if (!node || node.children.length === 0) return;
        node.collapsed = !node.collapsed;
        this.tree.set(next);
        // Undo restores move snapshots. Keep later manual disclosure changes in those snapshots.
        for (const entry of this.history) {
            const previous = findNode(entry.tree, id);
            if (previous?.children.length) previous.collapsed = node.collapsed;
        }
    }

    private saveMove(originTree: TreeNode[]): void {
        const id = ++nextMoveId;
        this.history.push({ id, tree: cloneNodes(originTree) });
        this.undoMoveId.set(id);
    }

    private syncAutoScroll(drag: DragSession, clientY: number, viewport: HTMLElement, rect: ViewportBounds): void {
        if (!this.autoScroll()) {
            this.stopAutoScroll(drag);
            return;
        }

        const topDistance = clientY - rect.top;
        const bottomDistance = rect.bottom - clientY;
        let speed = 0;
        if (topDistance < AUTO_SCROLL_EDGE) {
            speed = -Math.min(1, Math.max(0, (AUTO_SCROLL_EDGE - topDistance) / AUTO_SCROLL_EDGE));
        } else if (bottomDistance < AUTO_SCROLL_EDGE) {
            speed = Math.min(1, Math.max(0, (AUTO_SCROLL_EDGE - bottomDistance) / AUTO_SCROLL_EDGE));
        }

        drag.scrollSpeed = speed * AUTO_SCROLL_MAX_SPEED;

        if (speed === 0) {
            this.stopAutoScroll(drag);
            return;
        }

        if (drag.scrollRaf !== null) return;

        drag.scrollLast = performance.now();
        const tick = (now: number) => {
            if (this.drag !== drag) return;
            const dt = Math.min(32, now - drag.scrollLast) / 1000;
            drag.scrollLast = now;
            const before = viewport.scrollTop;
            const max = viewport.scrollHeight - viewport.clientHeight;
            viewport.scrollTop = Math.max(0, Math.min(max, before + drag.scrollSpeed * dt));
            if (viewport.scrollTop !== before) this.updateDrag(drag, drag.lastX, drag.lastY);
            if (drag.scrollRaf === null) return;
            if ((drag.scrollSpeed < 0 && viewport.scrollTop <= 0) || (drag.scrollSpeed > 0 && viewport.scrollTop >= max)) {
                this.stopAutoScroll(drag);
                return;
            }
            drag.scrollRaf = requestAnimationFrame(tick);
        };
        drag.scrollRaf = requestAnimationFrame(tick);
    }

    private stopAutoScroll(drag: DragSession): void {
        if (drag.scrollRaf !== null) {
            cancelAnimationFrame(drag.scrollRaf);
            drag.scrollRaf = null;
        }
        drag.scrollSpeed = 0;
    }

    private completeDrag(clientX: number, clientY: number): void {
        const drag = this.drag;
        if (!drag) return;

        if (!this.updateDrag(drag, clientX, clientY)) {
            this.cancelDrag(true);
            return;
        }
        const viewport = this.scrollElement();
        const viewportRect = viewport?.getBoundingClientRect();
        if (drag.mode === 'indicator') {
            const target = this.dropTarget();
            if (!target || target.invalid) {
                this.cancelDrag(true);
                return;
            }

            const nextTree = this.indicatorDropResult(drag, target);
            const nextRows = visibleRows(nextTree);
            const primaryId = drag.primaryId;
            const landingSlot = target.op === 'inside'
                ? (nextRows.find((row) => row.id === primaryId)?.slot ?? target.slot)
                : target.slot;

            const unchanged = JSON.stringify(drag.originTree) === JSON.stringify(nextTree);
            if (!unchanged) {
                this.saveMove(drag.originTree);
            }
            this.tree.set(nextTree);

            const from = { ...this.ghostPos() };
            const content = this.contentEl()?.nativeElement;
            const rect = content?.getBoundingClientRect();
            const ghostRect = this.ghostEl()?.nativeElement.getBoundingClientRect();
            const targetPoint = {
                x: (rect?.left ?? 0) + this.indicatorLeft(target.depth),
                y:
                    (rect?.top ?? viewportRect?.top ?? 0) +
                    landingSlot * ROW_HEIGHT -
                    (ghostRect?.height ?? 0) / 2
            };

            const label = this.ghost()?.label ?? '';
            this.endDragCommon(drag);

            this.flyGhost(from, targetPoint, { fade: true, exit: false, onDone: () => this.finishGhost() });
            this.focusRowSoon(primaryId);
            const destination = this.describeDestination(nextRows, primaryId);
            if (unchanged) this.announcement.set('Порядок не изменился');
            else this.announcement.set(destination ? `${label}: ${destination}` : `${label} перемещён`);
            return;
        }

        // Live mode
        const originTree = drag.originTree;
        const committed = cloneNodes(this.tree());
        const unchanged = JSON.stringify(originTree) === JSON.stringify(committed);
        const primaryId = drag.primaryId;
        const label = this.ghost()?.label ?? '';
        const content = this.contentEl()?.nativeElement;
        const contentRect = content?.getBoundingClientRect();
        const ghost = this.ghost();
        const landingId = ghost?.kind === 'row' ? ghost.rows[0].id : primaryId;
        const landingRow = this.visible().find((row) => row.id === landingId);
        const from = { ...this.ghostPos() };
        const to =
            contentRect && viewportRect && landingRow
                ? {
                      x: contentRect.left + (this.showDisclosure() ? this.contentIndent(landingRow.depth) : 0),
                      y: contentRect.top + landingRow.slot * ROW_HEIGHT
                  }
                : from;

        if (!unchanged) {
            this.saveMove(originTree);
        }

        this.endDragCommon(drag);
        this.flyGhost(from, to, {
            fade: false,
            exit: false,
            onDone: () => {
                this.placeholderIds.set(new Set());
                this.finishGhost();
                this.focusRowSoon(primaryId);
            }
        });

        if (unchanged) {
            this.announcement.set('Порядок не изменился');
        } else {
            const destination = this.describeDestination(this.visible(), primaryId);
            this.announcement.set(destination ? `${label}: ${destination}` : `${label} перемещён`);
        }
    }

    private cancelDrag(animate: boolean): void {
        const drag = this.drag;
        if (!drag) {
            this.finishPending();
            return;
        }

        const primaryId = drag.primaryId;
        const viewport = this.scrollElement();
        const viewportRect = viewport?.getBoundingClientRect();
        const from = { ...this.ghostPos() };
        const wasLive = drag.mode === 'live';

        // Also restore any branches expanded while hovering in indicator mode.
        this.tree.set(cloneNodes(drag.originTree));
        if (viewport) viewport.scrollTop = drag.originScrollTop;
        if (wasLive) this.placeholderIds.set(visibleSubtreeIds(this.visible(), drag.movingRootIds));

        const ghost = this.ghost();
        const isChip = ghost?.kind === 'chip';
        const content = this.contentEl()?.nativeElement;
        const contentRect = content?.getBoundingClientRect();
        const originId = ghost?.kind === 'row' ? ghost.rows[0].id : primaryId;
        const originRow = this.visible().find((row) => row.id === originId);
        const shift = !isChip && this.showDisclosure() && originRow ? this.contentIndent(originRow.depth) : 0;
        const to =
            contentRect && viewportRect && originRow
                ? {
                      x: contentRect.left + shift + (isChip ? DISCLOSURE_INSET : 0),
                      y: contentRect.top + originRow.slot * ROW_HEIGHT
                  }
                : { x: drag.contentLeft, y: viewportRect?.top ?? 0 };
        const shouldAnimate = animate && !this.motion.reduced && !!this.ghostEl();

        this.endDragCommon(drag);

        if (!shouldAnimate) {
            this.placeholderIds.set(new Set());
            this.finishGhost();
            this.focusRowSoon(primaryId);
            this.announcement.set('Перемещение отменено');
            return;
        }

        this.flyGhost(from, to, {
            fade: isChip,
            exit: true,
            onDone: () => {
                this.placeholderIds.set(new Set());
                this.finishGhost();
                this.focusRowSoon(primaryId);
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
        const tokens = this.motion.tokens(this.host.nativeElement);

        if (!element || tokens.reduced) {
            options.onDone();
            return;
        }

        this.flyActive = true;
        const run = ++this.ghostRun;
        const duration = options.exit ? tokens.durationXl : tokens.durationL;
        const easing = options.exit ? tokens.easingExit : tokens.easingNormal;

        this.motion.fly(element, from, to, { duration, easing, fade: options.fade }).then(() => {
            if (run !== this.ghostRun) return;
            this.flyActive = false;
            options.onDone();
        });
    }

    private finishGhost(): void {
        this.ghost.set(null);
        this.ghostPos.set({ x: 0, y: 0 });
    }

    private describeDestination(rows: readonly VisibleRow[], id: string): string {
        const row = rows.find((item) => item.id === id);
        if (!row) return '';
        const parent = row.parentId ? rows.find((item) => item.id === row.parentId) : null;
        const where = parent ? ` в ${parent.label}` : ' на верхнем уровне';
        return `уровень ${row.depth + 1}, позиция ${row.indexInParent + 1}${where}`;
    }

    private endDragCommon(drag: DragSession): void {
        this.clearAutoExpand(drag);
        this.stopAutoScroll(drag);
        this.detachWindowListeners();
        this.pending = null;
        this.drag = null;
        this.dragging.set(false);
        this.dropTarget.set(null);
        this.sourceIds.set(new Set());
        this.suppressClickUntil = performance.now() + 120;
        this.host.nativeElement.classList.remove('tree-host--pressing');
        this.host.nativeElement.classList.remove('tree-host--dragging');
    }

    private finishPending(): void {
        this.pending = null;
        this.detachWindowListeners();
        this.host.nativeElement.classList.remove('tree-host--pressing');
    }

    private finishWithoutAnimation(): void {
        if (this.drag) {
            this.endDragCommon(this.drag);
        } else {
            this.finishPending();
        }
        this.flyActive = false;
        this.ghostRun++;
        this.placeholderIds.set(new Set());
        this.sourceIds.set(new Set());
        this.dropTarget.set(null);
        this.finishGhost();
    }

    private clearAutoExpand(drag: DragSession | null): void {
        if (!drag) return;
        if (drag.autoExpandTimer !== null) {
            clearTimeout(drag.autoExpandTimer);
            drag.autoExpandTimer = null;
        }
        drag.autoExpandId = null;
    }

    private detachWindowListeners(): void {
        this.touchDrag.stop();
        window.removeEventListener('pointermove', this.onWindowPointerMove);
        window.removeEventListener('pointerup', this.onWindowPointerUp);
        window.removeEventListener('pointercancel', this.onWindowPointerCancel);
        window.removeEventListener('blur', this.onWindowBlur);
        window.removeEventListener('keydown', this.onWindowKeydown, true);
        window.removeEventListener('scroll', this.onScroll, true);
    }

    private scrollElement(): HTMLElement | null {
        return this.scrollContainer() ?? this.viewportEl()?.nativeElement ?? null;
    }

    private rowElement(id: string): HTMLElement | null {
        const content = this.contentEl()?.nativeElement;
        if (!content) return null;
        const rows = content.querySelectorAll<HTMLElement>('.tree-row');
        for (const row of rows) {
            if (row.dataset['rowId'] === id) return row;
        }
        return null;
    }

    private focusRow(id: string, preventScroll = true): void {
        const element = this.rowElement(id);
        if (!element) return;
        this.activeId.set(id);
        element.focus({ preventScroll });
    }

    private focusRowSoon(id: string): void {
        const run = this.ghostRun;
        window.setTimeout(() => {
            if (this.drag || this.destroyRef.destroyed || run !== this.ghostRun) return;
            const focused = document.activeElement;
            if (focused && focused !== document.body && focused !== this.rowElement(id)) return;
            this.focusRow(id, true);
        }, 0);
    }
}
