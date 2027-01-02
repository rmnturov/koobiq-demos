import { FocusMonitor } from '@angular/cdk/a11y';
import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqEmptyStateModule } from '@koobiq/components/empty-state';
import { KbqIconModule } from '@koobiq/components/icon';

@Component({
    selector: 'app-demo-load-error',
    imports: [KbqButtonModule, KbqEmptyStateModule, KbqIconModule],
    template: `
        <kbq-empty-state size="normal" [errorColor]="true" role="alert">
            <i kbq-empty-state-icon kbq-icon-item="kbq-triangle-exclamation_16" [big]="true" [fade]="true"></i>
            <h1 kbq-empty-state-title>Демка не грузится</h1>
            <div kbq-empty-state-text>
                Возможно, немного нейрослопа проскочило мимо тестов. Если снова сломается, напишите Роме Турову.
            </div>
            <div kbq-empty-state-actions>
                <button #retryButton kbq-button type="button" color="theme" kbqStyle="transparent" (click)="retry()">
                    Повторить
                </button>
            </div>
        </kbq-empty-state>
    `,
    styles: `
        :host {
            display: flex;
            min-block-size: 100%;
        }

        [kbq-empty-state-icon] {
            box-sizing: content-box;
            inline-size: 1em;
            block-size: 1em;
            text-align: center;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DemoLoadErrorComponent {
    private readonly focusMonitor = inject(FocusMonitor);
    private readonly retryButton = viewChild.required<ElementRef<HTMLButtonElement>>('retryButton');

    constructor() {
        afterNextRender(() => this.focusMonitor.focusVia(this.retryButton(), 'program', { preventScroll: true }));
    }

    protected retry(): void {
        location.reload();
    }
}
