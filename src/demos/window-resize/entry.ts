export const entry = {
    loadComponent: () => import('./window-resize.demo').then((m) => m.WindowResizeDemo)
};
