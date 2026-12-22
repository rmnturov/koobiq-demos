import { computed, Directive, input } from '@angular/core';

export type WindowInsets = Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>;

// Keep enough space for controls when the available area shrinks. Reduce
// competing insets in the same proportion, without reserving an unused side.
function inset(value: number, opposite: number, minimum: number): string {
  if (!value || value < 0) return '0px';
  const share = value / (value + Math.max(0, opposite || 0));
  return `clamp(0px, (100% - ${minimum}px) * ${share}, ${value}px)`;
}

@Directive({
  selector: '[appWindowBounds]',
  host: {
    class: 'windows',
    '[style.position]': "scope() === 'parent' ? 'absolute' : 'fixed'",
    '[style.inset]': 'offsets()',
    '[style.pointer-events]': "'none'",
  },
})
export class WindowBounds {
  readonly scope = input<'viewport' | 'parent'>('viewport');
  readonly insets = input<WindowInsets>({});

  protected readonly offsets = computed(() => {
    const { top = 0, right = 0, bottom = 0, left = 0 } = this.insets();
    return [
      inset(top, bottom, 200),
      inset(right, left, 240),
      inset(bottom, top, 200),
      inset(left, right, 240),
    ].join(' ');
  });
}
