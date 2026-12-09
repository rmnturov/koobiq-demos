import { DOCUMENT, DatePipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqDividerModule } from '@koobiq/components/divider';
import { KbqDropdownModule } from '@koobiq/components/dropdown';
import { KbqIconModule } from '@koobiq/components/icon';
import { KbqListModule } from '@koobiq/components/list';
import { KbqScrollbarViewport } from '@koobiq/components/scrollbar';
import { KbqTopBarModule } from '@koobiq/components/top-bar';

import { AutoRefreshController } from '../grid-auto-refresh/auto-refresh-controller';
import { REFRESH_INTERVALS } from '../grid-auto-refresh/demo-url-settings';
import { SEVERITY_LABELS, STATUS_LABELS } from '../grid-auto-refresh/incident-model';
import { IncidentServer } from '../grid-auto-refresh/incident-server';
import { NewRecordsNotice } from '../grid-auto-refresh/new-records-notice';

@Component({
  selector: 'list-auto-refresh-demo',
  imports: [
    DatePipe,
    FormsModule,
    KbqButtonModule,
    KbqDividerModule,
    KbqDropdownModule,
    KbqIconModule,
    KbqListModule,
    KbqScrollbarViewport,
    KbqTopBarModule,
    NewRecordsNotice,
  ],
  templateUrl: './list-auto-refresh.demo.html',
  styleUrl: './list-auto-refresh.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListAutoRefreshDemo {
  protected readonly state = new AutoRefreshController(new IncidentServer());
  protected readonly activeIncident = computed(
    () => this.state.card() ?? this.state.visibleRows().at(0),
  );
  protected readonly intervals = REFRESH_INTERVALS;
  protected readonly severityLabels = SEVERITY_LABELS;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly newIds = computed(() => {
    const arrivals = new Set(this.state.newlyAppliedIds());
    return new Set(
      untracked(this.state.visibleRows)
        .filter(({ id }) => arrivals.has(id))
        .map(({ id }) => id),
    );
  });
  protected readonly refreshing = signal(false);
  protected readonly instantNoticeExit = signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly details = viewChild.required<ElementRef<HTMLElement>>('details');
  private readonly notice = viewChild.required('notice', { read: ElementRef<HTMLElement> });
  private readonly refreshButton = viewChild.required('refreshButton', {
    read: ElementRef<HTMLButtonElement>,
  });
  private returningToTop = false;

  constructor() {
    const syncVisibility = () => void this.state.setVisibility(this.document.hidden);
    afterNextRender(() => {
      syncVisibility();
      this.state.start();
      this.document.addEventListener('visibilitychange', syncVisibility);
    });
    this.destroy.onDestroy(() => {
      this.document.removeEventListener('visibilitychange', syncVisibility);
      this.state.destroy();
    });
  }

  protected intervalLabel(ms: number): string {
    return ms ? `Каждые ${ms / 1000} с` : 'Выключено';
  }

  protected selectIncident([id]: readonly string[]): void {
    const incident = this.state.visibleRows().find((row) => row.id === id);
    if (!incident) return;

    const changed = this.activeIncident()?.id !== id;
    this.state.openCard(incident);
    if (changed) this.details().nativeElement.scrollTop = 0;
  }

  protected async refresh(event: MouseEvent): Promise<void> {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.instantNoticeExit.set(event.detail === 0);

    if (await this.state.refresh()) {
      this.restoreNoticeFocus();
      const viewport = this.viewport().nativeElement;
      this.returningToTop = viewport.scrollTop > 0;
      afterNextRender(
        () => {
          if (!this.returningToTop) return;
          viewport.scrollTo({
            top: 0,
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          });
        },
        { injector: this.injector },
      );
    }

    this.refreshing.set(false);
  }

  protected dismissNotice(event: MouseEvent): void {
    this.instantNoticeExit.set(event.detail === 0);
    this.restoreNoticeFocus();
    this.state.dismissPendingNotice();
  }

  protected interactWithList(): void {
    this.state.protect('Работа со списком');
    if (!this.returningToTop) return;
    this.returningToTop = false;
    const viewport = this.viewport().nativeElement;
    viewport.scrollTo({ top: viewport.scrollTop, behavior: 'instant' });
  }

  protected onScroll(): void {
    const { scrollTop, scrollHeight, clientHeight } = this.viewport().nativeElement;
    if (this.returningToTop) {
      if (scrollTop <= 1) this.returningToTop = false;
      return;
    }
    if (scrollTop <= 0) return;

    this.state.protect('Прокрутка списка');
    if (scrollHeight - scrollTop - clientHeight < 240) this.state.loadMore();
  }

  private restoreNoticeFocus(): void {
    if (this.notice().nativeElement.contains(this.document.activeElement)) {
      this.refreshButton().nativeElement.focus();
    }
  }
}
