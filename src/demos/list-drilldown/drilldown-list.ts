import { FocusMonitor } from '@angular/cdk/a11y';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  Injector,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqIconModule } from '@koobiq/components/icon';
import { KbqListModule, type KbqListSelectionChange } from '@koobiq/components/list';
import { KbqScrollbarViewport } from '@koobiq/components/scrollbar';
import { DrilldownTransition } from '../drilldown-menu/menu/drilldown-menu-transition';
import type { ListEntry } from './list-drilldown.data';

interface ListScreen {
  readonly id: string;
  readonly label: string;
  readonly parentLabel?: string;
  readonly entries: readonly ListEntry[];
  readonly itemsScrolled: ReturnType<typeof signal<boolean>>;
  readonly opener?: HTMLElement;
}

type NavigationOrigin = 'keyboard' | 'mouse';

const REVEAL_INSET = 48;

interface ListSelection {
  readonly entryId: string;
  readonly sections: readonly string[];
}

@Component({
  selector: 'demo-drilldown-list',
  imports: [FormsModule, KbqButtonModule, KbqIconModule, KbqListModule, KbqScrollbarViewport],
  host: { role: 'navigation', '[class.fit-content]': 'fitContent()' },
  templateUrl: './drilldown-list.html',
  styleUrl: './drilldown-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrilldownList {
  readonly label = input.required<string>();
  readonly entries = input.required<readonly ListEntry[]>();
  readonly initialRootSelection = input<string>();
  readonly fitContent = input(false, { transform: booleanAttribute });
  readonly showSectionChevrons = input(true);
  readonly showSelectedSectionMarker = input(false, { transform: booleanAttribute });
  readonly entrySelected = output<ListEntry>();
  readonly sticky = signal(true);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly focusMonitor = inject(FocusMonitor);
  private readonly transition = new DrilldownTransition();
  private readonly positions = new Map<string, { top: number; headerHeight: number }>();
  private readonly selection = linkedSignal<ListSelection | undefined>(() => {
    const entryId = this.initialRootSelection();
    return entryId === undefined ? undefined : { entryId, sections: [] };
  });
  private heightAnimation?: Animation;
  private navigating = false;

  protected readonly selectedLevel = computed(() => this.selection()?.sections.at(-1) ?? 'root');
  protected readonly selectedValues = computed(() => {
    const selection = this.selection();
    return selection ? [selection.entryId] : [];
  });
  protected readonly selectedSections = computed(() => new Set(this.selection()?.sections));
  protected readonly noSelection: string[] = [];

  protected readonly screens = linkedSignal<readonly ListScreen[]>(() => [
    {
      id: 'root',
      label: this.label(),
      entries: this.entries(),
      itemsScrolled: signal(false),
    },
  ]);
  protected readonly activeId = signal('root');
  protected readonly announcement = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.transition.destroy();
      this.heightAnimation?.cancel();
    });
  }

  protected preserveSelection(
    screen: ListScreen,
    { option, source }: KbqListSelectionChange<string>,
  ): void {
    const previousSelection =
      this.selectedLevel() === screen.id ? this.selection()?.entryId : undefined;
    const opensSection = !!screen.entries.find(({ id }) => id === option.value)?.children;
    if (!opensSection && (option.selected || option.value !== previousSelection)) return;

    // Keep section openers unselected and retain the last explicit selection on a repeated click.
    if (opensSection) option.selected = false;
    if (previousSelection !== undefined) {
      const previous = source.options.find(({ value }) => value === previousSelection);
      if (previous) previous.selected = true;
    }
  }

  protected select(screen: ListScreen, ids: string[]): void {
    const entry = screen.entries.find(({ id }) => id === ids[0]);
    if (
      !entry ||
      entry.children ||
      (this.selectedLevel() === screen.id && this.selection()?.entryId === entry.id)
    )
      return;

    const screens = this.screens();
    const sections = screens.slice(1, screens.indexOf(screen) + 1).map(({ id }) => id);
    this.selection.set({ entryId: entry.id, sections });
    this.entrySelected.emit(entry);
  }

  protected activate(entry: ListEntry, event: MouseEvent | KeyboardEvent): void {
    const opener = event.currentTarget;
    if (!entry.children || this.navigating || !(opener instanceof HTMLElement)) return;
    const parent = this.screens().at(-1)!;
    this.savePosition(parent.id);
    const next: ListScreen = {
      id: entry.id,
      label: entry.label,
      parentLabel: parent.label,
      entries: entry.children,
      itemsScrolled: signal(false),
      opener,
    };
    this.navigating = true;
    this.screens.update((screens) => [...screens, next]);
    this.activeId.set(next.id);
    this.animate(parent, next, 'forward', event.detail === 0 ? 'keyboard' : 'mouse');
    this.announcement.set(`Раздел «${next.label}». Пунктов: ${next.entries.length}`);
  }

  protected back(origin: NavigationOrigin): void {
    const screens = this.screens();
    if (screens.length < 2 || this.navigating) return;
    const from = screens.at(-1)!;
    const to = screens.at(-2)!;
    this.navigating = true;
    this.activeId.set(to.id);
    this.animate(from, to, 'back', origin);
    this.announcement.set(`Раздел «${to.label}». Пунктов: ${to.entries.length}`);
  }

  protected entryKeydown(event: KeyboardEvent, entry: ListEntry): void {
    if (!entry.children || !['Enter', ' ', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    this.activate(entry, event);
  }

  protected screenKeydown(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'Escape'].includes(event.key) || this.screens().length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    this.back('keyboard');
  }

  setSticky(value: boolean): void {
    this.savePosition(this.activeId());
    this.sticky.set(value);
    afterNextRender(() => this.restorePosition(this.activeId()), { injector: this.injector });
  }

  private savePosition(id: string): void {
    const screen = this.screenElement(id)!;
    const header = screen.querySelector<HTMLElement>('.back-header');
    const viewport =
      this.sticky() && !this.fitContent() && header
        ? screen.querySelector<HTMLElement>('.items-viewport')!
        : screen;
    this.positions.set(id, { top: viewport.scrollTop, headerHeight: header?.offsetHeight ?? 0 });
  }

  private restorePosition(id: string): void {
    const position = this.positions.get(id);
    if (!position) return;
    const screen = this.screenElement(id)!;
    const header = screen.querySelector<HTMLElement>('.back-header');
    const items = screen.querySelector<HTMLElement>('.items-viewport')!;
    const pinned = this.sticky() && !this.fitContent() && !!header;
    // Keep the first visible item's position when changing scroll owners. Hidden ancestor
    // screens are restored only after they become visible, when their geometry is available.
    const top = position.top
      ? Math.max(0, position.top + (header?.offsetHeight ?? 0) - position.headerHeight)
      : 0;
    screen.scrollTop = pinned ? 0 : top;
    items.scrollTop = pinned ? top : 0;
  }

  private animate(
    from: ListScreen,
    to: ListScreen,
    direction: 'forward' | 'back',
    origin: NavigationOrigin,
  ): void {
    afterNextRender(
      () => {
        const previous = this.screenElement(from.id);
        const target = this.screenElement(to.id)!;
        const fitContent = this.fitContent();
        const disabled = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.transition.run({
          from: previous,
          to: target,
          direction,
          mode: 'side-by-side',
          targetWidth: target.clientWidth,
          disabled,
          settled: () => {
            this.navigating = false;
            if (direction === 'back') {
              this.screens.update((screens) => screens.slice(0, -1));
              this.positions.delete(from.id);
            }
          },
        });
        let heightAnimation: Animation | undefined;
        if (fitContent && !disabled && previous) {
          this.heightAnimation?.cancel();
          heightAnimation = this.host.nativeElement.animate(
            [{ height: `${previous.offsetHeight}px` }, { height: `${target.offsetHeight}px` }],
            { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          );
          this.heightAnimation = heightAnimation;
        }
        this.restorePosition(to.id);
        const selected =
          direction === 'forward' && this.selectedLevel() === to.id
            ? Array.from(target.querySelectorAll<HTMLElement>('[data-entry]')).find(
                (row) => row.dataset['entry'] === this.selection()?.entryId,
              )
            : undefined;
        const option =
          direction === 'back'
            ? from.opener
            : (selected ?? target.querySelector<HTMLElement>('[data-entry]'));
        const focusTarget = option ?? target.querySelector<HTMLElement>('.back-row');
        if (!focusTarget) return;

        const inset = direction === 'forward' ? REVEAL_INSET : 0;
        if (heightAnimation) {
          // Wait for the outer layout to settle and respect any focus change during the transition.
          heightAnimation.onfinish = () => {
            if (this.activeId() === to.id && focusTarget.matches(':focus')) {
              this.revealEntry(target, focusTarget, inset);
            }
          };
        } else {
          this.revealEntry(target, focusTarget, inset);
        }
        this.focusMonitor.focusVia(focusTarget, origin, { preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  private revealEntry(screen: HTMLElement, entry: HTMLElement, inset: number): void {
    if (!this.fitContent()) {
      const items = screen.classList.contains('sticky')
        ? screen.querySelector<HTMLElement>('.items-viewport')
        : null;
      this.revealInViewport(items?.contains(entry) ? items : screen, entry, inset, screen);
    }

    const page = this.host.nativeElement.closest<HTMLElement>('kbq-scrollbar');
    if (page) {
      this.revealInViewport(page, entry, inset);
    } else {
      entry.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  }

  private revealInViewport(
    viewport: HTMLElement,
    entry: HTMLElement,
    inset: number,
    screen?: HTMLElement,
  ): void {
    if (viewport.scrollHeight <= viewport.clientHeight) return;

    const top = viewport.getBoundingClientRect().top + viewport.clientTop;
    const bottom = top + viewport.clientHeight;
    const row = entry.getBoundingClientRect();
    if (row.top < top) {
      viewport.scrollTop += row.top - top - inset;
    } else if (row.bottom > bottom) {
      const target = viewport.scrollTop + row.bottom - bottom + inset;
      const endSpace = Math.ceil(target - (viewport.scrollHeight - viewport.clientHeight));
      if (screen && inset > 0 && endSpace > 0) {
        screen.style.setProperty('--drilldown-list-end-space', `${endSpace}px`);
      }
      viewport.scrollTop = target;
    }
  }

  private screenElement(id: string): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(`[data-screen="${id}"]`);
  }
}
