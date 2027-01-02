export const entry = {
    loadComponent: () => import('./non-modal-window.demo').then((m) => m.NonModalWindowDemo),
    example: () => import('./non-modal-window-example').then((m) => m.NonModalWindowExample)
};
