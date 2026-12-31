export const entry = {
    loadComponent: () => import('./hello.demo').then((m) => m.HelloDemo)
};
