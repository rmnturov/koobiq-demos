import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqToggleModule } from '@koobiq/components/toggle';
import { defaultCornerVisibility, type ResizeOptions, ResizeWindow } from './resize-window';

export type ResizeExampleConfig = {
  options?: Partial<ResizeOptions>;
  movable?: boolean;
  highlightToggle?: boolean;
  highlightScrollbars?: boolean;
  initialSize?: { width: number; height: number };
  imageAspectRatio?: number;
  roundedGrip?: 'dark' | 'light';
  expandOnDoubleClick?: boolean;
  maximizeOnDoubleClick?: boolean;
  boundsInset?: number;
  windowTitle?: string;
  horizontalOverflow?: boolean;
};

const baseOptions: ResizeOptions = {
  zones: 'both',
  axes: 'both',
  cornerVisibility: defaultCornerVisibility,
  gridStep: 0,
  limits: { minWidth: 176, minHeight: 128 },
  snapPoints: { widths: [], heights: [], sizes: [] },
};

@Component({
  selector: 'app-resize-window-example',
  imports: [KbqButtonModule, KbqToggleModule, ResizeWindow],
  templateUrl: './resize-window-example.html',
  styleUrl: './resize-window-example.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResizeWindowExample {
  readonly config = input.required<ResizeExampleConfig>();
  readonly label = input.required<string>();
  protected readonly options = computed(() => ({ ...baseOptions, ...this.config().options }));
  protected readonly size = computed(
    () => this.config().initialSize ?? { width: 352, height: 216 },
  );
  protected readonly open = signal(true);
  protected readonly revision = signal(0);
  protected readonly highlight = signal(true);
  protected readonly showHighlight = computed(
    () => !!this.config().highlightToggle && this.highlight(),
  );
  protected readonly window = viewChild(ResizeWindow);
  private readonly resetButton = viewChild.required('resetButton', {
    read: ElementRef<HTMLButtonElement>,
  });
  private readonly injector = inject(Injector);

  protected closeWindow(): void {
    this.open.set(false);
    this.resetButton().nativeElement.focus({ preventScroll: true });
  }

  protected resetWindow(): void {
    if (!this.open()) {
      this.open.set(true);
      afterNextRender(() => this.window()?.focusInitial(), { injector: this.injector });
    }
    this.revision.update((value) => value + 1);
  }
}
