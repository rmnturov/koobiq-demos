export const entry = {
    loadComponent: () => import('./shadow-tuner.demo').then((m) => m.ShadowTunerDemo)
};
