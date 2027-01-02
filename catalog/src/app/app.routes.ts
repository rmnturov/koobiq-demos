import { Routes } from '@angular/router';
import { CatalogComponent } from './catalog/catalog.component';
import { DemoShellComponent } from './shell/demo-shell.component';

export const routes: Routes = [
    {
        path: '',
        component: DemoShellComponent,
        children: [{ path: '', pathMatch: 'full', component: CatalogComponent }]
    },
    { path: '**', redirectTo: '' }
];
