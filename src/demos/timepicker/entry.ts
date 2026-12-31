export const entry = {
    loadComponent: () => import('./timepicker.demo').then((m) => m.TimepickerDemo)
};
