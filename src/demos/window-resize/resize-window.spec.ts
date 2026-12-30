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
