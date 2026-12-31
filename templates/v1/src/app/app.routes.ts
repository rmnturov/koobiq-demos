import { Routes } from '@angular/router';
import { demo } from '../demos/demos.registry';
import { buildDemoRoutes } from './demo-routes';
import { DemoShellComponent } from './shell/demo-shell.component';

export const routes: Routes = [
    {
        path: 'demo',
        component: DemoShellComponent,
        children: buildDemoRoutes([demo])
    },
    {
        path: '',
        pathMatch: 'full',
        redirectTo: () => {
            // RouterLink from the breadcrumb must load a different document.
            // A standalone ng serve (the ZIP project) starts at / instead.
            if (location.pathname !== '/') location.assign('/');
            return '/demo/' + demo.slug;
        }
    },
    { path: '**', redirectTo: '' }
];

if (demo.example) {
    routes.unshift({ path: 'example/' + demo.slug, title: demo.title, loadComponent: demo.example });
}
