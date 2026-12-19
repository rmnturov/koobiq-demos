import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { KbqIcon } from '@koobiq/components/icon';
import { KbqLink } from '@koobiq/components/link';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { ICellRendererParams } from 'ag-grid-community';
import { IncidentRow, ObjectSignalRow } from './grid-cell-edit.data';

type ObjectLinkCellRendererParams = ICellRendererParams<ObjectSignalRow, string> & {
  openObjectDetails?: (row: ObjectSignalRow) => void;
};

@Component({
  selector: 'demo-object-link-cell-renderer',
  imports: [KbqLink],
  template: `
    <a
      kbqLink
      [href]="objectHref"
      [tabIndex]="-1"
      (mousedown)="keepGridCellFocus($event)"
      (click)="openDetails($event)"
      >{{ objectName }}</a
    >
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ObjectLinkCellRenderer implements ICellRendererAngularComp {
  private readonly changeDetector = inject(ChangeDetectorRef);
  protected objectName = '';
  protected objectHref = '#object-details';

  private objectRow?: ObjectSignalRow;
  private openObjectDetails?: (row: ObjectSignalRow) => void;

  agInit(params: ObjectLinkCellRendererParams): void {
    this.update(params);
  }

  refresh(params: ObjectLinkCellRendererParams): boolean {
    this.update(params);
    this.changeDetector.markForCheck();
    return true;
  }

  protected keepGridCellFocus(event: MouseEvent): void {
    event.preventDefault();
  }

  protected openDetails(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.objectRow) this.openObjectDetails?.(this.objectRow);
  }

  private update(params: ObjectLinkCellRendererParams): void {
    this.objectName = params.valueFormatted ?? params.value ?? '';
    this.objectRow = params.data;
    this.objectHref = params.data ? `#${params.data.id}` : '#object-details';
    this.openObjectDetails = params.openObjectDetails;
  }
}

@Component({
  selector: 'demo-grid-cell-renderer',
  styleUrl: './grid-cell-renderer.scss',
  imports: [KbqIcon, KbqLink],
  template: `
    <div class="demo-cell__content">
      @if (linkUrl) {
        <a
          kbqLink
          class="demo-cell__link"
          [href]="linkUrl"
          [tabIndex]="-1"
          target="_blank"
          rel="noreferrer"
          (keydown)="onLinkKeydown($event)"
          (click)="$event.stopPropagation()"
          (dblclick)="$event.stopPropagation()"
          >{{ cellValue.trim() ? cellValue : 'Источник инцидента' }}</a
        >
      } @else {
        <span>{{ cellValue }}</span>
      }
    </div>
    @if (isEditable) {
      <span class="demo-cell__edit-indicator" aria-hidden="true">
        <span class="demo-cell__edit-indicator-inner">
          <i kbq-icon="kbq-pencil_16" color="contrast"></i>
        </span>
      </span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DemoGridCellRenderer implements ICellRendererAngularComp {
  private readonly changeDetector = inject(ChangeDetectorRef);
  protected cellValue = '';
  protected linkUrl = '';
  protected isEditable = false;

  agInit(params: ICellRendererParams<IncidentRow, string>): void {
    this.update(params);
  }

  refresh(params: ICellRendererParams<IncidentRow, string>): boolean {
    this.update(params);
    this.changeDetector.markForCheck();
    return true;
  }

  protected onLinkKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') event.stopPropagation();
    // Prevent both AG Grid clearing the title and WebKit navigating back.
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  private update(params: ICellRendererParams<IncidentRow, string>): void {
    this.cellValue = params.valueFormatted ?? params.value ?? '';
    this.linkUrl = params.column?.getColId() === 'title' ? (params.data?.referenceUrl ?? '') : '';
    this.isEditable = params.colDef?.editable === true;
  }
}
