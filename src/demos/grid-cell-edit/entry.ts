export const entry = {
    loadComponent: () => import('./grid-cell-edit.demo').then((m) => m.GridCellEditDemo)
};
