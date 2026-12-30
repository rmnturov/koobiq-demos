import { describe, expect, it } from 'vitest';

import {
    applyIndicatorDrop,
    clampDepth,
    extractNodes,
    figmaTree,
    findNode,
    insertAtFlatSlot,
    liveBounds,
    movingRoots,
    pluralItems,
    resolveIndicatorTarget,
    sameTreeOrder,
    visibleRows
} from './tree-model';

const ids = (tree: Parameters<typeof visibleRows>[0]) => visibleRows(tree).map((row) => `${row.id}:${row.depth}:${row.slot}`);

describe('tree-model', () => {
    it('flattens the Figma tree into visible rows', () => {
        const rows = visibleRows(figmaTree());
        expect(rows.map((row) => row.id)).toEqual([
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
        expect(rows[2]).toMatchObject({ depth: 2, parentId: '1.1', slot: 2 });
    });

    it('hides children of a collapsed container', () => {
        const tree = figmaTree();
        findNode(tree, '2')!.collapsed = true;
        expect(visibleRows(tree).map((row) => row.id)).toEqual(['1', '1.1', '1.1.1', '1.1.2', '1.1.3', '1.2', '2']);
    });

    it('ignores disclosure but detects reordered children even inside a collapsed branch', () => {
        const before = figmaTree();
        const after = figmaTree();
        after[0].collapsed = true;
        expect(sameTreeOrder(before, after)).toBe(true);

        before[0].collapsed = true;
        after[0].children.reverse();
        expect(sameTreeOrder(before, after)).toBe(false);
    });

    it('detects a change of parent even when the flattened order stays the same', () => {
        const before = figmaTree();
        const after = figmaTree();
        const siblings = after[0].children;
        siblings[0].children.push(siblings.pop()!);
        expect(sameTreeOrder(before, after)).toBe(false);
    });

    it('resolves hit zones for a container: quarter before, half inside, quarter after', () => {
        const tree = figmaTree();
        findNode(tree, '2')!.collapsed = true;
        const rows = visibleRows(tree);
        const options = { allowLeafContainer: false, rowHeight: 32 };

        expect(resolveIndicatorTarget(rows, new Set(['1.2']), '2', 2, options)).toMatchObject({
            op: 'before',
            slot: 6,
            depth: 0,
            invalid: false
        });
        expect(resolveIndicatorTarget(rows, new Set(['1.2']), '2', 16, options)).toMatchObject({
            op: 'inside',
            targetId: '2',
            invalid: false,
            expand: '2'
        });
        expect(resolveIndicatorTarget(rows, new Set(['1.2']), '2', 30, options)).toMatchObject({
            op: 'after',
            slot: 7,
            depth: 0,
            invalid: false
        });
    });

    it('plain leaf inserts before on the top half and after on the bottom half', () => {
        const rows = visibleRows(figmaTree());
        const options = { allowLeafContainer: false, rowHeight: 32 };

        expect(resolveIndicatorTarget(rows, new Set(['1.2']), '2.1.1', 6, options)).toMatchObject({
            op: 'before',
            depth: 2
        });
        expect(resolveIndicatorTarget(rows, new Set(['1.2']), '2.1.1', 24, options)).toMatchObject({
            op: 'after',
            depth: 2,
            slot: 9
        });
    });

    it('marks a blocked container, a blocked row and own descendants as invalid', () => {
        const tree = figmaTree();
        findNode(tree, '2.1')!.blockInside = true;
        findNode(tree, '2.1.2')!.blockDrop = true;
        const rows = visibleRows(tree);
        const options = { allowLeafContainer: false, rowHeight: 32 };

        expect(resolveIndicatorTarget(rows, new Set(['1.2']), '2.1', 16, options)).toMatchObject({
            op: 'inside',
            invalid: true,
            reason: 'blocked'
        });
        expect(resolveIndicatorTarget(rows, new Set(['1.2']), '2.1.2', 2, options)).toMatchObject({
            invalid: true,
            reason: 'blocked'
        });
        expect(resolveIndicatorTarget(rows, new Set(['1.1']), '1.1.2', 16, options)).toMatchObject({
            invalid: true,
            reason: 'descendant'
        });
        expect(resolveIndicatorTarget(rows, new Set(['1.1']), '1.1', 16, options)).toBeNull();
    });

    it.each([['before', 4], ['after', 28]] as const)('rejects insertion %s a child of a blocked parent', (op, y) => {
        const tree = figmaTree();
        findNode(tree, '2.1')!.blockInside = true;
        const roots = new Set(['1.2']);
        const target = resolveIndicatorTarget(visibleRows(tree), roots, '2.1.1', y, {
            allowLeafContainer: false,
            rowHeight: 32
        })!;
        expect(target).toMatchObject({ op, invalid: true, reason: 'blocked' });
        expect(applyIndicatorDrop(tree, roots, { ...target, invalid: false }, false)).toEqual(tree);
    });

    it('converting a leaf into a container is opt-in', () => {
        const rows = visibleRows(figmaTree());
        const target = resolveIndicatorTarget(rows, new Set(['1.2']), '1.1.1', 16, {
            allowLeafContainer: true,
            rowHeight: 32
        });
        expect(target).toMatchObject({ op: 'inside', invalid: false, convertLeaf: true });
    });

    it.each([
        ['first', ['notes', 'archive', 'drafts']],
        ['alphabetical', ['archive', 'notes', 'drafts']],
        ['last', ['archive', 'drafts', 'notes']]
    ] as const)('uses the %s rule only when the drop specifies the parent', (position, expected) => {
        const nodes = [
            {
                id: 'documents',
                label: 'Документы',
                children: [
                    { id: 'archive', label: 'Архив', children: [] },
                    { id: 'drafts', label: 'Черновики', children: [] }
                ]
            },
            { id: 'notes', label: 'Заметки', children: [] }
        ];
        const rows = visibleRows(nodes);
        const roots = new Set(['notes']);
        const options = { allowLeafContainer: false, rowHeight: 32 };

        const inside = resolveIndicatorTarget(rows, roots, 'documents', 16, options)!;
        const inserted = applyIndicatorDrop(nodes, roots, inside, false, position);
        expect(inserted[0].children.map((node) => node.id)).toEqual(expected);

        const before = resolveIndicatorTarget(rows, roots, 'archive', 2, options)!;
        const exact = applyIndicatorDrop(nodes, roots, before, false, position);
        expect(exact[0].children.map((node) => node.id)).toEqual(['notes', 'archive', 'drafts']);
    });

    it('drops before, after and inside with the same rules as the indicator', () => {
        const tree = figmaTree();
        const before = applyIndicatorDrop(tree, new Set(['1.2']), {
            op: 'before',
            targetId: '2',
            slot: 6,
            depth: 0,
            invalid: false
        }, false);
        expect(ids(before)).toEqual([
            '1:0:0',
            '1.1:1:1',
            '1.1.1:2:2',
            '1.1.2:2:3',
            '1.1.3:2:4',
            '1.2:0:5',
            '2:0:6',
            '2.1:1:7',
            '2.1.1:2:8',
            '2.1.2:2:9'
        ]);

        const inside = applyIndicatorDrop(tree, new Set(['1.2']), {
            op: 'inside',
            targetId: '2.1',
            slot: 8,
            depth: 2,
            invalid: false
        }, false);
        const rows = visibleRows(inside);
        const moved = rows.find((row) => row.id === '1.2')!;
        expect(moved).toMatchObject({ depth: 2, parentId: '2.1', indexInParent: 0 });
    });

    it('moves a whole subtree and converts a leaf when allowed', () => {
        const tree = figmaTree();
        const group = applyIndicatorDrop(tree, new Set(['1.1']), {
            op: 'inside',
            targetId: '2',
            slot: 6,
            depth: 1,
            invalid: false
        }, false);
        expect(visibleRows(group).find((row) => row.id === '1.1.3')).toMatchObject({ depth: 2, parentId: '1.1' });

        const converted = applyIndicatorDrop(tree, new Set(['1.2']), {
            op: 'inside',
            targetId: '1.1.1',
            slot: 3,
            depth: 3,
            invalid: false,
            convertLeaf: true
        }, true);
        expect(visibleRows(converted).find((row) => row.id === '1.2')).toMatchObject({
            depth: 3,
            parentId: '1.1.1',
            indexInParent: 0
        });
    });

    it('moves an unchecked descendant independently of its checked ancestors', () => {
        const tree = figmaTree();
        const checked = new Set(['1.2', '2.1']);
        expect([...movingRoots(tree, checked, '2.1.1')]).toEqual(['2.1.1']);
    });

    it('moves several checked rows as siblings, including a checked parent with children', () => {
        const tree = figmaTree();
        findNode(tree, '1.2')!.checked = true;
        findNode(tree, '2.1')!.checked = true;
        findNode(tree, '1.1.2')!.checked = true;
        const checked = new Set(['1.2', '2.1', '1.1.2']);
        const roots = movingRoots(tree, checked, '1.2');
        // 2.1 is not an ancestor of any other checked row here; all three are roots.
        expect([...roots].sort()).toEqual(['1.1.2', '1.2', '2.1']);

        const nestedChecked = new Set(['2', '2.1', '2.1.1']);
        expect([...movingRoots(tree, nestedChecked, '2.1')]).toEqual(['2']);

        const extracted = extractNodes(tree, new Set(['2.1', '1.2']));
        expect(extracted.moving.map((node) => node.id)).toEqual(['1.2', '2.1']);
        expect(visibleRows(extracted.rest).map((row) => row.id)).not.toContain('2.1.1');
    });

    it('clamps live depth using the neighbours and inserts at a flat slot', () => {
        const tree = figmaTree();
        const extracted = extractNodes(tree, new Set(['1.2']));
        const restRows = visibleRows(extracted.rest);
        // Between Item 1.1.3 (depth 2) and Item 2 (depth 0): min 0, max 3.
        const slot = restRows.findIndex((row) => row.id === '2');
        expect(liveBounds(restRows, slot)).toEqual({ min: 0, max: 3 });
        expect(clampDepth(restRows, slot, 5)).toBe(3);
        expect(clampDepth(restRows, slot, -2)).toBe(0);

        const nested = insertAtFlatSlot(extracted.rest, restRows, extracted.moving, 2, 2);
        const rows = visibleRows(nested);
        expect(rows.find((row) => row.id === '1.2')).toMatchObject({
            depth: 2,
            parentId: '1.1',
            indexInParent: 0
        });
        expect(rows.find((row) => row.id === '1.1.1')).toMatchObject({ depth: 2, parentId: '1.1' });
    });

    it('expands a collapsed parent when a live drop nests into it', () => {
        const tree = figmaTree();
        findNode(tree, '2')!.collapsed = true;
        const extracted = extractNodes(tree, new Set(['1.2']));
        const restRows = visibleRows(extracted.rest);
        const slot = restRows.length;
        const next = insertAtFlatSlot(extracted.rest, restRows, extracted.moving, slot, 1);
        const node = findNode(next, '2')!;
        expect(node.collapsed).toBe(false);
        expect(node.children.map((child) => child.id)).toContain('1.2');
    });

    it('formats item counts in Russian', () => {
        expect(pluralItems(1)).toBe('1 элемент');
        expect(pluralItems(3)).toBe('3 элемента');
        expect(pluralItems(5)).toBe('5 элементов');
        expect(pluralItems(11)).toBe('11 элементов');
    });
});
