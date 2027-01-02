import { importProvidersFrom } from '@angular/core';
import { KbqLuxonDateModule } from '@koobiq/angular-luxon-adapter/adapter';

export const entry = {
    loadComponent: () => import('./timepicker-compare.demo').then((m) => m.TimepickerCompareDemo),
    providers: [importProvidersFrom(KbqLuxonDateModule)]
};
