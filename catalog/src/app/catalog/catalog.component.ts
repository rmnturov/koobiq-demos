import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DemoInfo } from '../../demos/demo.types';
import { DEMOS } from '../../demos/demos.registry';

@Component({
    selector: 'app-catalog',
    templateUrl: './catalog.component.html',
    styleUrl: './catalog.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class CatalogComponent {
    readonly demos = input<readonly DemoInfo[]>(DEMOS);

    /** В каталог идут только видимые: у скрытых остается маршрут, но не карточка. */
    protected readonly visible = computed(() => this.demos().filter((demo) => !demo.hidden));
}
