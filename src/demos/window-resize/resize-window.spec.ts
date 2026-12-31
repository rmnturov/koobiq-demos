import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ResizeWindow, type ResizeOptions } from './resize-window';

async function openPopover() {
  const fixture = TestBed.createComponent(ResizeWindow);
  const host: HTMLElement = fixture.nativeElement;
  const surface = host.querySelector<HTMLElement>('.surface')!;
  const bounds = document.createElement('div');
  bounds.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
  let top = 200;
  host.getBoundingClientRect = () => new DOMRect(100, top, 320, 184);
  surface.getBoundingClientRect = () =>
    new DOMRect(100, top, 320, parseFloat(surface.style.height) || 184);
  fixture.componentRef.setInput('title', 'Поповер');
  fixture.componentRef.setInput('kind', 'popover');
  fixture.componentRef.setInput('boundsElement', bounds);
  fixture.componentRef.setInput('options', {
    zones: 'both',
    axes: 'both',
    limits: { minWidth: 224, minHeight: 160 },
    gridStep: 0,
    snapPoints: { widths: [], heights: [], sizes: [] },
    cornerVisibility: 'always',
  } satisfies ResizeOptions);
  await fixture.whenStable();
  return {
    fixture,
    surface,
    gear: surface.querySelector<HTMLButtonElement>('button[aria-label="Размер"]')!,
    scrollTo: (y: number) => (top = y),
  };
}

describe('popover resize', () => {
  it('keeps the scrolled popover size when dismissing the editor', async () => {
    const { fixture, surface, gear, scrollTo } = await openPopover();
    scrollTo(468);
    gear.click();
    await fixture.whenStable();
    gear.click();
    await fixture.whenStable();

    expect(surface.getBoundingClientRect().height).toBe(184);
    expect(surface.querySelector('.size-editor')).toBeNull();
  });

  it('still fits the restored layout if the viewport changed during editing', async () => {
    const { fixture, surface, gear, scrollTo } = await openPopover();
    gear.click();
    await fixture.whenStable();
    scrollTo(468);
    window.dispatchEvent(new Event('resize'));
    await fixture.whenStable();
    gear.click();
    await fixture.whenStable();

    expect(surface.getBoundingClientRect().height).toBe(120);
  });

  it('suppresses the click following Escape even if the pointer never moved', async () => {
    const { fixture, surface } = await openPopover();
    const edge = surface.querySelector<HTMLButtonElement>('.handle--bottom')!;
    edge.setPointerCapture = vi.fn();
    edge.hasPointerCapture = () => true;
    edge.releasePointerCapture = vi.fn();
    const pointer = { pointerId: 1, isPrimary: true, bubbles: true };
    edge.dispatchEvent(new PointerEvent('pointerdown', pointer));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(edge.releasePointerCapture).toHaveBeenCalledWith(1);
    edge.dispatchEvent(new PointerEvent('pointerup', pointer));
    edge.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }));
    await fixture.whenStable();
    expect(surface.querySelector('.size-editor')).toBeNull();

    edge.dispatchEvent(new PointerEvent('pointerdown', pointer));
    edge.dispatchEvent(new PointerEvent('pointerup', pointer));
    edge.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }));
    await fixture.whenStable();
    expect(surface.querySelector('.size-editor')).not.toBeNull();
  });
});

describe('nonmodal resize gestures', () => {
  async function openWindow() {
    const fixture = TestBed.createComponent(ResizeWindow);
    const host: HTMLElement = fixture.nativeElement;
    const surface = host.querySelector<HTMLElement>('.surface')!;
    const bounds = document.createElement('div');
    bounds.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
    host.getBoundingClientRect = () => new DOMRect(100, 120, 320, 240);
    surface.getBoundingClientRect = () =>
      new DOMRect(
        100 + (parseFloat(surface.style.left) || 0),
        120 + (parseFloat(surface.style.top) || 0),
        parseFloat(surface.style.width) || 320,
        parseFloat(surface.style.height) || 240,
      );
    fixture.componentRef.setInput('title', 'Окно');
    fixture.componentRef.setInput('kind', 'nonmodal');
    fixture.componentRef.setInput('boundsElement', bounds);
    fixture.componentRef.setInput('boundsInset', 0);
    fixture.componentRef.setInput('maximizeOnDoubleClick', true);
    fixture.componentRef.setInput('expandOnDoubleClick', true);
    fixture.componentRef.setInput('showSizeEditor', false);
    fixture.componentRef.setInput('options', {
      zones: 'both',
      axes: 'both',
      limits: { minWidth: 176, minHeight: 128 },
      gridStep: 0,
      snapPoints: { widths: [], heights: [], sizes: [] },
      cornerVisibility: 'always',
    } satisfies ResizeOptions);
    await fixture.whenStable();
    const doubleClick = async (target: string, altKey = false) => {
      surface
        .querySelector(target)!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true, altKey }));
      await fixture.whenStable();
    };
    return { fixture, surface, doubleClick, rect: () => fixture.componentInstance.dimensions() };
  }

  it('moves only the clicked edge without Alt and restores it on repeat', async () => {
    const { doubleClick, rect } = await openWindow();
    const original = rect()!;
    await doubleClick('.handle--right');
    expect(rect()).toEqual({ ...original, width: 700 });
    await doubleClick('.handle--right');
    expect(rect()).toEqual(original);
    await doubleClick('.handle--top');
    expect(rect()).toEqual({ ...original, top: -120, height: 360 });
    await doubleClick('.handle--top');
    expect(rect()).toEqual(original);
  });

  it('restores independent edge expansions in either order', async () => {
    const { doubleClick, rect } = await openWindow();
    const original = rect()!;
    for (const [first, second] of [
      ['bottom', 'right'],
      ['right', 'bottom'],
    ]) {
      await doubleClick('.handle--right');
      await doubleClick('.handle--bottom');
      expect(rect()).toEqual({ ...original, width: 700, height: 480 });
      await doubleClick('.handle--' + first);
      expect(rect()).toEqual(
        first === 'bottom' ? { ...original, width: 700 } : { ...original, height: 480 },
      );
      await doubleClick('.handle--' + second);
      expect(rect()).toEqual(original);
    }
  });

  it('ignores a redundant edge expansion when restoring a corner', async () => {
    const { doubleClick, rect } = await openWindow();
    const original = rect();
    await doubleClick('.handle--bottom-right');
    await doubleClick('.handle--right');
    await doubleClick('.handle--bottom-right');
    expect(rect()).toEqual(original);
  });

  it('keeps maximizing when the user presses the window body', async () => {
    const { doubleClick, surface, rect } = await openWindow();
    const cancel = vi.fn();
    surface.style.setProperty('--resize-expand-duration', '200ms');
    Object.defineProperty(surface, 'animate', {
      value: vi.fn(() => ({ cancel, finished: new Promise(() => {}) })),
    });
    vi.stubGlobal('matchMedia', () => new EventTarget());
    try {
      await doubleClick('.window-move-area');
      expect(surface.animate).toHaveBeenCalledOnce();
      surface
        .querySelector('.body-scroll')!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      expect(cancel).not.toHaveBeenCalled();
      expect(rect()).toEqual({ left: -100, top: -120, width: 800, height: 600 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps diagonal hit areas without a visible grip in the playground sides mode', async () => {
    const { fixture, surface } = await openWindow();
    fixture.componentRef.setInput('options', {
      ...fixture.componentInstance.options(),
      zones: 'sides',
    });
    await fixture.whenStable();
    expect(surface.querySelectorAll('.handle--diagonal')).toHaveLength(4);
    expect(surface.querySelector('.corner-art')).toBeNull();
  });

  it.each(['popover', 'modal'])(
    'preserves the fixed top of a %s during Alt+Shift resizing',
    async (kind) => {
      const { fixture, surface, rect } = await openWindow();
      fixture.componentRef.setInput('kind', kind);
      if (kind === 'modal') fixture.componentRef.setInput('resizeAlignment', 'top-center');
      await fixture.whenStable();
      const corner = surface.querySelector<HTMLButtonElement>('.handle--bottom-right')!;
      corner.setPointerCapture = vi.fn();
      corner.hasPointerCapture = () => false;
      const pointer = {
        pointerId: 1,
        isPrimary: true,
        bubbles: true,
        shiftKey: true,
        altKey: true,
      };
      corner.dispatchEvent(new PointerEvent('pointerdown', pointer));
      corner.dispatchEvent(
        new PointerEvent('pointermove', { ...pointer, clientX: 20, clientY: 15 }),
      );
      corner.dispatchEvent(new PointerEvent('pointerup', pointer));
      expect(rect()!.width).toBeGreaterThan(320);
      expect(rect()!.top).toBe(0);
      expect(rect()!.width / rect()!.height).toBeCloseTo(4 / 3);
      if (kind === 'modal') expect(rect()!.left + rect()!.width / 2).toBe(160);
    },
  );

  it('restores a custom rectangle after maximizing and toggles the two axes independently with Alt', async () => {
    const { doubleClick, rect } = await openWindow();
    const original = rect()!;
    const full = { left: -100, top: -120, width: 800, height: 600 };
    await doubleClick('.window-move-area');
    expect(rect()).toEqual(full);
    await doubleClick('.window-move-area');
    expect(rect()).toEqual(original);
    await doubleClick('.handle--right', true);
    expect(rect()).toEqual({ ...original, left: -100, width: 800 });
    await doubleClick('.handle--top', true);
    expect(rect()).toEqual(full);
    await doubleClick('.handle--left', true);
    expect(rect()).toEqual({ ...original, top: -120, height: 600 });
    await doubleClick('.handle--bottom', true);
    expect(rect()).toEqual(original);
  });

  it.each([
    ['top-left', -20, -15],
    ['top-right', 20, -15],
    ['bottom-left', -20, 15],
    ['bottom-right', 20, 15],
  ] as const)(
    'resizes around the center with Alt+Shift on %s',
    async (handle, clientX, clientY) => {
      const { surface, rect } = await openWindow();
      const corner = surface.querySelector<HTMLButtonElement>('.handle--' + handle)!;
      corner.setPointerCapture = vi.fn();
      corner.hasPointerCapture = () => false;
      const pointer = {
        pointerId: 1,
        isPrimary: true,
        bubbles: true,
        shiftKey: true,
        altKey: true,
      };
      corner.dispatchEvent(new PointerEvent('pointerdown', pointer));
      corner.dispatchEvent(new PointerEvent('pointermove', { ...pointer, clientX, clientY }));
      const centered = { left: -20, top: -15, width: 360, height: 270 };
      expect(rect()).toEqual(centered);
      document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', shiftKey: true }));
      expect(rect()?.width).toBe(340);
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Alt', shiftKey: true, altKey: true }),
      );
      expect(rect()).toEqual(centered);
      corner.dispatchEvent(new PointerEvent('pointerup', pointer));
      expect(rect()).toEqual(centered);
    },
  );

  it('applies and releases Shift during a drag even without another pointer move', async () => {
    const { fixture, surface, rect } = await openWindow();
    const edge = surface.querySelector<HTMLButtonElement>('.handle--right')!;
    edge.setPointerCapture = vi.fn();
    edge.hasPointerCapture = () => false;
    const pointer = { pointerId: 1, isPrimary: true, bubbles: true };
    edge.dispatchEvent(new PointerEvent('pointerdown', pointer));
    edge.dispatchEvent(new PointerEvent('pointermove', { ...pointer, clientX: 40 }));
    expect(rect()?.height).toBe(240);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true }));
    expect(rect()).toEqual({ left: 0, top: -15, width: 360, height: 270 });
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift' }));
    expect(rect()?.height).toBe(240);
    edge.dispatchEvent(new PointerEvent('pointerup', pointer));
    await fixture.whenStable();
    expect(rect()?.width).toBe(360);
  });
});
