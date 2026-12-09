import { InteractivityChecker } from '@angular/cdk/a11y';
import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: 'ag-grid-angular[demoGridTabExit]' })
export class GridTabExit {
  constructor() {
    const grid = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const checker = inject(InteractivityChecker);
    const onKeydown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.key !== 'Tab' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      const candidates = Array.from(
        grid.ownerDocument.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, a[href], [tabindex]',
        ),
      ).filter(
        (element) =>
          !grid.contains(element) &&
          !element.closest('[inert], [aria-hidden="true"]') &&
          checker.isFocusable(element) &&
          checker.isTabbable(element),
      );
      if (event.shiftKey) candidates.reverse();
      const direction = event.shiftKey
        ? Node.DOCUMENT_POSITION_PRECEDING
        : Node.DOCUMENT_POSITION_FOLLOWING;
      const target = candidates.find(
        (element) => grid.compareDocumentPosition(element) & direction,
      );
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      target.focus();
    };
    grid.addEventListener('keydown', onKeydown, true);
    inject(DestroyRef).onDestroy(() => grid.removeEventListener('keydown', onKeydown, true));
  }
}
