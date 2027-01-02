export const entry = {
    loadComponent: () => import('./tree-drag-reorder.demo').then((m) => m.TreeDragReorderDemo)
};
