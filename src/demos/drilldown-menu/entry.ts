export const entry = {
    loadComponent: () => import('./drilldown-menu.demo').then((m) => m.DrilldownMenuDemo)
};
