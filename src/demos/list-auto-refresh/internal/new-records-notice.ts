import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqIconModule } from '@koobiq/components/icon';

import { AnimatedNoticeText } from './animated-notice-text';
import type { GridDemoSettings } from './demo-url-settings';

@Component({
  selector: 'incident-new-records-notice',
  imports: [AnimatedNoticeText, KbqButtonModule, KbqIconModule],
  templateUrl: './new-records-notice.html',
  styleUrl: './new-records-notice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewRecordsNotice {
  readonly text = input.required<string>();
  readonly visible = input.required<boolean>();
  readonly instantExit = input(false);
  readonly appearance = input<GridDemoSettings['noticeStyle']>('neutral');
  readonly showRecords = output<MouseEvent>();
  readonly dismiss = output<MouseEvent>();
  protected readonly noticeText = signal('');

  constructor() {
    effect(() => {
      // Keep the last label during exit, after the pending count has already reset.
      if (this.visible()) this.noticeText.set(this.text());
    });
  }
}
