export const entry = {
    loadComponent: () => import('./time-input.demo').then((m) => m.TimeInputDemo)
};
