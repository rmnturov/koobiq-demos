import { Routes } from '@angular/router';
import { DEMOS } from '../demos/demos.registry';
import { CatalogComponent } from './catalog/catalog.component';
import { buildDemoRoutes } from './demo-routes';
import { DemoShellComponent } from './shell/demo-shell.component';

export const routes: Routes = [
    {
        path: 'example/non-modal-window',
        title: 'Немодальное окно',
        loadComponent: () =>
            import('../demos/non-modal-window/non-modal-window-example').then((m) => m.NonModalWindowExample)
    },
    {
        path: '',
        component: DemoShellComponent,
        children: [
            { path: '', pathMatch: 'full', component: CatalogComponent },
            { path: 'demo', children: buildDemoRoutes(DEMOS) }
        ]
    },
    { path: '**', redirectTo: '' }
];
