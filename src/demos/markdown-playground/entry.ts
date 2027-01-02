export const entry = {
    loadComponent: () => import('./markdown-playground.demo').then((m) => m.MarkdownPlaygroundDemo)
};
