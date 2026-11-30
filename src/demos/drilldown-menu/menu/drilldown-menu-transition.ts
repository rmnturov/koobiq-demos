export type DrilldownTransitionMode = 'slide' | 'side-by-side';

export interface DrilldownTransitionRequest {
  panel: HTMLElement;
  from: HTMLElement | null;
  to: HTMLElement;
  direction: 'forward' | 'back';
  mode: DrilldownTransitionMode;
  targetWidth: number;
  targetHeight: number;
  disabled: boolean;
  settled: () => void;
  position?: () => void;
}

export class DrilldownTransition {
  private request?: DrilldownTransitionRequest;
  private readonly layers = new Set<HTMLElement>();
  private timer?: ReturnType<typeof setTimeout>;
  private frame?: number;
  private removeListener?: () => void;

  run(request: DrilldownTransitionRequest): void {
    this.cancelPending();
    this.request = request;
    const { panel, from, to, targetWidth, targetHeight, direction, mode, disabled } = request;
    const sign = direction === 'forward' ? 1 : -1;
    const sideBySide = mode === 'side-by-side' && !disabled;
    const distance = sideBySide ? 8 : targetWidth;
    const duration = sideBySide ? 250 : 200;
    const easing = sideBySide ? 'cubic-bezier(0.22, 1, 0.36, 1)' : 'var(--drilldown-easing)';
    const timing = `${duration}ms ${easing}`;
    const entering = !this.layers.has(to) || to.hidden;
    if (from) {
      this.layers.add(from);
      from.hidden = false;
    }
    this.layers.add(to);
    to.hidden = false;
    if (entering && from !== to && from && !disabled) {
      to.style.transition = 'none';
      to.style.transform = `translateX(${sign * distance}px)`;
      to.style.opacity = sideBySide ? '0' : '';
      to.style.filter = sideBySide ? 'blur(3px)' : '';
      void to.offsetWidth;
    }
    panel.style.transition = disabled
      ? 'none'
      : `width ${timing}, height ${timing}`;
    panel.style.width = `${targetWidth}px`;
    panel.style.height = `${targetHeight}px`;
    const screenTransition = sideBySide
      ? `transform ${timing}, opacity ${timing}, filter ${timing}`
      : `transform ${timing}`;
    for (const layer of this.layers) {
      const active = layer === to;
      layer.style.transition = disabled ? 'none' : screenTransition;
      layer.style.transform = `translateX(${active ? 0 : -sign * distance}px)`;
      layer.style.opacity = sideBySide ? (active ? '1' : '0') : '';
      layer.style.filter = sideBySide ? (active ? 'blur(0px)' : 'blur(3px)') : '';
    }
    if (disabled) {
      this.finish();
      return;
    }
    const done = (event: TransitionEvent) => {
      if (event.target === to && event.propertyName === 'transform') this.finish();
    };
    to.addEventListener('transitionend', done);
    this.removeListener = () => to.removeEventListener('transitionend', done);
    this.timer = setTimeout(() => this.finish(), duration + 50);
    if (request.position && typeof requestAnimationFrame !== 'undefined') {
      const position = () => {
        if (this.request !== request) return;
        request.position!();
        this.frame = requestAnimationFrame(position);
      };
      this.frame = requestAnimationFrame(position);
    }
  }

  finish(): void {
    const request = this.request;
    this.cancelPending();
    this.request = undefined;
    if (!request) return;
    for (const layer of this.layers) {
      layer.hidden = layer !== request.to;
      layer.style.transition = 'none';
      layer.style.opacity = '';
      layer.style.filter = '';
      if (layer !== request.to) this.layers.delete(layer);
    }
    request.position?.();
    request.settled();
  }

  destroy(): void {
    this.cancelPending();
    this.request = undefined;
    this.layers.clear();
  }

  private cancelPending(): void {
    clearTimeout(this.timer);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.removeListener?.();
    this.removeListener = undefined;
    this.frame = undefined;
  }
}
