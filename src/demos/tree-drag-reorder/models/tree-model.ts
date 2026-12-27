export interface TreeNode {
    id: string;
    label: string;
    children: TreeNode[];
    /** A container shows its children only when it is not collapsed. */
    collapsed?: boolean;
    /** Defaults to true. A locked row stays selectable but cannot be picked up. */
    draggable?: boolean;
    /** Row shows a lock icon. */
    locked?: boolean;
    /** Compact secondary caption next to the label. */
    note?: string;
    /** Middle of the row refuses nesting and paints the red frame. */
    blockInside?: boolean;
    /** The whole row refuses a drop. */
    blockDrop?: boolean;
    /** Initial checkbox state for the multi-select example. */
    checked?: boolean;
}

export interface VisibleRow {
    id: string;
    label: string;
    depth: number;
    parentId: string | null;
    indexInParent: number;
    siblingCount: number;
    hasChildren: boolean;
    collapsed: boolean;
    node: TreeNode;
    /** Position in the rendered list, top to bottom. */
    slot: number;
}

export type DropOp = 'before' | 'after' | 'inside';

export interface DropTarget {
    op: DropOp;
    targetId: string;
    /** Gap where the insertion line sits, in visible rows of the current tree. */
    slot: number;
    depth: number;
    invalid: boolean;
    reason?: 'self' | 'descendant' | 'blocked' | 'leaf';
    /** Collapsed container that should expand after the hover delay. */
    expand?: string;
    /** Leaf that turns into a container when the drop lands. */
    convertLeaf?: boolean;
}

export function cloneNodes(nodes: readonly TreeNode[]): TreeNode[] {
    return nodes.map((node) => ({ ...node, children: cloneNodes(node.children) }));
}

export function collectChecked(nodes: readonly TreeNode[], out: Set<string> = new Set()): Set<string> {
    for (const node of nodes) {
        if (node.checked) out.add(node.id);
        collectChecked(node.children, out);
    }
    return out;
}

export function visibleRows(
    nodes: readonly TreeNode[],
    depth = 0,
    parentId: string | null = null,
    startSlot = 0,
    out: VisibleRow[] = []
): VisibleRow[] {
    let slot = startSlot;

    nodes.forEach((node, indexInParent) => {
        out.push({
            id: node.id,
            label: node.label,
            depth,
            parentId,
            indexInParent,
            siblingCount: nodes.length,
            hasChildren: node.children.length > 0,
            collapsed: !!node.collapsed,
            node,
            slot
        });
        slot++;

        if (node.children.length > 0 && !node.collapsed) {
            visibleRows(node.children, depth + 1, node.id, slot, out);
            slot = out.length;
        }
    });

    return out;
}

export function findNode(nodes: readonly TreeNode[], id: string): TreeNode | null {
    for (const node of nodes) {
        if (node.id === id) return node;
        const nested = findNode(node.children, id);
        if (nested) return nested;
    }

    return null;
}

export function findParent(nodes: readonly TreeNode[], id: string): TreeNode | null {
    for (const node of nodes) {
        if (node.children.some((child) => child.id === id)) return node;
        const nested = findParent(node.children, id);
        if (nested) return nested;
    }

    return null;
}

export function isDescendant(nodes: readonly TreeNode[], ancestorId: string, id: string): boolean {
    const ancestor = findNode(nodes, ancestorId);
    if (!ancestor) return false;

    return subtreeIds([ancestor]).includes(id) && ancestorId !== id;
}

export function subtreeIds(nodes: readonly TreeNode[], out: string[] = []): string[] {
    for (const node of nodes) {
        out.push(node.id);
        subtreeIds(node.children, out);
    }

    return out;
}

/** Visible rows that belong to the subtree rooted at each given id. */
export function visibleSubtreeIds(rows: readonly VisibleRow[], rootIds: ReadonlySet<string>): Set<string> {
    const result = new Set<string>();

    for (const row of rows) {
        if (!rootIds.has(row.id)) continue;
        result.add(row.id);
        const end = subtreeEnd(rows, row.slot);
        for (let at = row.slot + 1; at < end; at++) result.add(rows[at].id);
    }

    return result;
}

/** First slot right after the visible subtree of `rows[slot]`. */
export function subtreeEnd(rows: readonly VisibleRow[], slot: number): number {
    if (slot < 0 || slot >= rows.length) return rows.length;
    const { depth } = rows[slot];
    let at = slot + 1;
    while (at < rows.length && rows[at].depth > depth) at++;

    return at;
}

export interface ExtractedNodes {
    rest: TreeNode[];
    moving: TreeNode[];
}

/**
 * Removes the given subtrees and returns them in document order.
 * A selected node whose ancestor is also selected is not extracted twice.
 */
export function extractNodes(nodes: readonly TreeNode[], rootIds: ReadonlySet<string>): ExtractedNodes {
    const moving: TreeNode[] = [];
    const removed = new Set<string>();

    const gather = (list: readonly TreeNode[]) => {
        for (const node of list) {
            if (rootIds.has(node.id)) {
                moving.push({ ...node, children: cloneNodes(node.children) });
                removed.add(node.id);
                subtreeIds(node.children).forEach((id) => removed.add(id));
                continue;
            }
            gather(node.children);
        }
    };
    gather(nodes);

    const rebuild = (list: readonly TreeNode[]): TreeNode[] =>
        list
            .filter((node) => !removed.has(node.id))
            .map((node) => ({ ...node, children: rebuild(node.children) }));

    return { rest: rebuild(nodes), moving };
}

/** Top-level ids to move: checked nodes without a checked ancestor. */
export function movingRoots(nodes: readonly TreeNode[], checked: ReadonlySet<string>, draggedId: string): Set<string> {
    const roots = new Set<string>();

    const pickChecked = (list: readonly TreeNode[]) => {
        for (const node of list) {
            if (checked.has(node.id)) {
                roots.add(node.id);
                continue;
            }
            pickChecked(node.children);
        }
    };

    if (checked.has(draggedId)) {
        pickChecked(nodes);
        return roots;
    }

    // Dragging a nested row that belongs to a checked branch moves the checked ancestor.
    const path = pathTo(nodes, draggedId);
    const checkedAncestor = path?.find((id) => checked.has(id)) ?? null;
    if (checkedAncestor) {
        pickChecked(nodes);
        return roots;
    }

    return new Set([draggedId]);
}

/** Ids from the root down to, but not including, `id`. */
export function pathTo(nodes: readonly TreeNode[], id: string, trail: string[] = []): string[] | null {
    for (const node of nodes) {
        if (node.id === id) return trail;
        const nested = pathTo(node.children, id, [...trail, node.id]);
        if (nested) return nested;
    }

    return null;
}

export function descendantIds(nodes: readonly TreeNode[], ids: ReadonlySet<string>): Set<string> {
    const result = new Set<string>();
    for (const id of ids) {
        result.add(id);
        const node = findNode(nodes, id);
        if (node) subtreeIds(node.children, []).forEach((child) => result.add(child));
    }

    return result;
}

export interface IndicatorTargetOptions {
    allowLeafContainer: boolean;
    rowHeight: number;
}

export function acceptsInside(node: TreeNode, allowLeafContainer: boolean): boolean {
    return node.children.length > 0 || !!allowLeafContainer;
}

/**
 * The top quarter inserts before a container and the middle half inserts inside.
 * The bottom quarter inserts before its first visible child, or after the container
 * when collapsed. Plain leaves split their row in half between before and after.
 */
export function resolveIndicatorTarget(
    rows: readonly VisibleRow[],
    movingRootsIds: ReadonlySet<string>,
    hitId: string,
    yWithin: number,
    options: IndicatorTargetOptions
): DropTarget | null {
    const hit = rows.find((row) => row.id === hitId);
    if (!hit) return null;

    const moving = descendantIdsFromRows(rows, movingRootsIds);
    const h = options.rowHeight;
    const next = rows[hit.slot + 1];
    // Both sides of the gap above the first child use the same insertion target.
    const atFirstChildGap = yWithin > (h * 3) / 4 && next?.parentId === hitId && !hit.node.blockDrop && !moving.has(hitId);
    const target = atFirstChildGap ? next : hit;
    const targetId = target.id;
    if (moving.has(targetId) && movingRootsIds.has(targetId)) return null;

    if (moving.has(targetId)) {
        return { op: 'inside', targetId, slot: target.slot + 1, depth: target.depth + 1, invalid: true, reason: 'descendant' };
    }

    if (target.node.blockDrop) {
        return { op: 'inside', targetId, slot: target.slot + 1, depth: target.depth + 1, invalid: true, reason: 'blocked' };
    }

    const canContain = acceptsInside(target.node, options.allowLeafContainer);
    const before = atFirstChildGap || yWithin < (canContain ? h / 4 : h / 2);
    if (!canContain || before || yWithin > (h * 3) / 4) {
        const parent = rows.find((row) => row.id === target.parentId);
        const gap: DropTarget = {
            op: before ? 'before' : 'after',
            targetId,
            slot: before ? target.slot : subtreeEnd(rows, target.slot),
            depth: target.depth,
            invalid: false
        };
        return parent?.node.blockInside ? { ...gap, invalid: true, reason: 'blocked' } : gap;
    }

    if (target.node.blockInside) {
        return { op: 'inside', targetId, slot: target.slot + 1, depth: target.depth + 1, invalid: true, reason: 'blocked' };
    }

    const isLeafContainer = target.node.children.length === 0 && options.allowLeafContainer;

    return {
        op: 'inside',
        targetId,
        slot: target.slot + 1,
        depth: target.depth + 1,
        invalid: false,
        expand: target.hasChildren && target.collapsed ? targetId : undefined,
        convertLeaf: isLeafContainer || undefined
    };
}

function descendantIdsFromRows(rows: readonly VisibleRow[], rootIds: ReadonlySet<string>): Set<string> {
    const result = new Set(rootIds);

    for (const row of rows) {
        if (!rootIds.has(row.id)) continue;
        const end = subtreeEnd(rows, row.slot);
        for (let at = row.slot + 1; at < end; at++) result.add(rows[at].id);
    }

    return result;
}

export type InsideDropPosition = 'first' | 'alphabetical' | 'last';

const compareLabels = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' }).compare;

/** Moves the subtrees of `rootIds` according to an already validated drop target. */
export function applyIndicatorDrop(
    nodes: readonly TreeNode[],
    rootIds: ReadonlySet<string>,
    target: DropTarget,
    allowLeafContainer: boolean,
    insidePosition: InsideDropPosition = 'first'
): TreeNode[] {
    if (target.invalid) return cloneNodes(nodes);

    const { rest, moving } = extractNodes(nodes, rootIds);
    if (moving.length === 0) return rest;

    const tree = cloneNodes(rest);
    const insert = (children: TreeNode[], index: number) => {
        children.splice(index, 0, ...cloneNodes(moving));
    };

    if (target.op === 'inside') {
        // A parent may have lost its last child during extraction. Validate against the original tree.
        const original = findNode(nodes, target.targetId);
        const container = findNode(tree, target.targetId);
        if (!original || !container || original.blockInside || !acceptsInside(original, allowLeafContainer)) {
            return cloneNodes(nodes);
        }
        if (container.collapsed) container.collapsed = false;
        insert(container.children, insidePosition === 'first' ? 0 : container.children.length);
        if (insidePosition === 'alphabetical') {
            container.children.sort((left, right) => compareLabels(left.label, right.label));
        }
        return tree;
    }

    const parent = findParent(tree, target.targetId);
    if (parent?.blockInside) return cloneNodes(nodes);
    const siblings = parent ? parent.children : tree;
    const index = siblings.findIndex((node) => node.id === target.targetId);
    if (index < 0) return cloneNodes(nodes);
    insert(siblings, target.op === 'before' ? index : index + 1);

    return tree;
}

export interface LiveBounds {
    min: number;
    max: number;
}

/** Allowed depth at a flat insertion slot, following the neighbours above and below. */
export function liveBounds(rows: readonly VisibleRow[], slot: number): LiveBounds {
    const above = slot > 0 ? rows[slot - 1] : null;
    const below = slot < rows.length ? rows[slot] : null;
    const min = below ? below.depth : 0;
    const max = above ? above.depth + 1 : 0;

    return { min, max: Math.max(min, max) };
}

export function clampDepth(rows: readonly VisibleRow[], slot: number, depth: number): number {
    const bounds = liveBounds(rows, slot);
    return Math.min(Math.max(depth, bounds.min), bounds.max);
}

export function liveInsertionParent(rows: readonly VisibleRow[], slot: number, depth: number): VisibleRow | null {
    for (let index = slot - 1; index >= 0; index--) {
        if (rows[index].depth < depth) return rows[index];
    }

    return null;
}

/**
 * Inserts moving subtrees between visible rows of `restTree`. The first row of each
 * moving subtree gets `depth`; its children keep their relative indentation.
 */
export function insertAtFlatSlot(
    restTree: readonly TreeNode[],
    restRows: readonly VisibleRow[],
    moving: readonly TreeNode[],
    slot: number,
    depth: number
): TreeNode[] {
    const tree = cloneNodes(restTree);
    if (moving.length === 0) return tree;

    const at = Math.min(Math.max(slot, 0), restRows.length);

    const parentId = liveInsertionParent(restRows, at, depth)?.id ?? null;
    const parent = parentId ? findNode(tree, parentId) : null;
    if (parentId && !parent) return tree;
    if (parent?.collapsed) parent.collapsed = false;

    const siblings = parent ? parent.children : tree;
    const siblingSlots = new Map<string, number>();
    for (const row of restRows) siblingSlots.set(row.id, row.slot);

    let index = siblings.length;
    if (parent && !restRows.some((row) => row.parentId === parentId)) {
        // A collapsed parent has no visible children: nesting puts the item first.
        index = 0;
    } else {
        for (let i = 0; i < siblings.length; i++) {
            const start = siblingSlots.get(siblings[i].id);
            if (start !== undefined && start >= at) {
                index = i;
                break;
            }
        }
        // Children hidden inside another collapsed sibling were not in `restRows`;
        // when nothing starts after the slot the item goes to the end of the group.
    }

    siblings.splice(index, 0, ...cloneNodes(moving));

    return tree;
}


export function pluralItems(count: number): string {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return `${count} элемент`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} элемента`;
    return `${count} элементов`;
}


/** The shared tree from the Figma examples: Item 1 … Item 2.1.2. */
export function figmaTree(): TreeNode[] {
    return [
        {
            id: '1',
            label: 'Item 1',
            children: [
                {
                    id: '1.1',
                    label: 'Item 1.1',
                    children: [
                        { id: '1.1.1', label: 'Item 1.1.1', children: [] },
                        { id: '1.1.2', label: 'Item 1.1.2', children: [] },
                        { id: '1.1.3', label: 'Item 1.1.3', children: [] }
                    ]
                },
                { id: '1.2', label: 'Item 1.2', children: [] }
            ]
        },
        {
            id: '2',
            label: 'Item 2',
            children: [
                {
                    id: '2.1',
                    label: 'Item 2.1',
                    children: [
                        { id: '2.1.1', label: 'Item 2.1.1', children: [] },
                        { id: '2.1.2', label: 'Item 2.1.2', children: [] }
                    ]
                }
            ]
        }
    ];
}
