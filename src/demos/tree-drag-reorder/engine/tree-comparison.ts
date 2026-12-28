import { Directive, computed, contentChildren } from '@angular/core';

import { TreeList } from './tree-list';

@Directive({
    selector: '[treeComparison]',
    exportAs: 'treeComparison'
})
export class TreeComparison {
    private readonly trees = contentChildren(TreeList, { descendants: true });

    private readonly undoTree = computed(() => {
        let latest: TreeList | undefined;
        let latestMoveId = 0;
        for (const tree of this.trees()) {
            const moveId = tree.lastUndoMoveId();
            if (moveId !== null && moveId > latestMoveId) {
                latest = tree;
                latestMoveId = moveId;
            }
        }
        return latest;
    });

    readonly canUndo = computed(() => this.undoTree() !== undefined);

    undo(): void {
        this.undoTree()?.undo();
    }

    reset(): void {
        for (const tree of this.trees()) tree.reset();
    }
}
