export const entry = {
    loadComponent: () => import('./notification-status-tenant.demo').then((m) => m.NotificationStatusTenantDemo)
};
