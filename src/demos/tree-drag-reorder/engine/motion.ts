import { Injectable } from '@angular/core';

export const DRAG_DURATION_REDUCTION = 50;

export interface MotionTokens {
    durationXs: number;
    durationS: number;
    durationL: number;
    durationXl: number;
    durationXxl: number;
    easingNormal: string;
    easingEnter: string;
    easingExit: string;
    reduced: boolean;
}

const FALLBACK: Omit<MotionTokens, 'reduced'> = {
    durationXs: 50,
    durationS: 100,
    durationL: 150,
    durationXl: 200,
    durationXxl: 300,
    easingNormal: 'cubic-bezier(0.2, 0, 0.38, 0.9)',
    easingEnter: 'cubic-bezier(0, 0, 0.38, 0.9)',
    easingExit: 'cubic-bezier(0.2, 0, 1, 0.9)'
};

@Injectable({ providedIn: 'root' })
export class MotionService {
    private readonly media =
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            ? window.matchMedia('(prefers-reduced-motion: reduce)')
            : null;

    get reduced(): boolean {
        return this.media?.matches ?? false;
    }

    /** Reads the motion variables from the live theme, so the demo follows the Koobiq tokens. */
    tokens(element?: HTMLElement | null): MotionTokens {
        const style = typeof window === 'undefined'
            ? undefined
            : getComputedStyle(element ?? document.body ?? document.documentElement);
        const duration = (name: string, fallback: number) => {
            const value = parseFloat(style?.getPropertyValue(name) ?? '');
            return Math.max(0, (Number.isFinite(value) ? value : fallback) - DRAG_DURATION_REDUCTION);
        };
        const easing = (name: string, fallback: string) =>
            style?.getPropertyValue(name).trim() || fallback;

        return {
            durationXs: duration('--kbq-duration-xs', FALLBACK.durationXs),
            durationS: duration('--kbq-duration-s', FALLBACK.durationS),
            durationL: duration('--kbq-duration-l', FALLBACK.durationL),
            durationXl: duration('--kbq-duration-xl', FALLBACK.durationXl),
            durationXxl: duration('--kbq-duration-xxl', FALLBACK.durationXxl),
            easingNormal: easing('--kbq-easing-normal', FALLBACK.easingNormal),
            easingEnter: easing('--kbq-easing-enter', FALLBACK.easingEnter),
            easingExit: easing('--kbq-easing-exit', FALLBACK.easingExit),
            reduced: this.reduced
        };
    }

    /** Animates a fixed drag preview toward a landing point. Returns a promise that never rejects. */
    fly(
        element: HTMLElement,
        from: { x: number; y: number },
        to: { x: number; y: number },
        options: { duration: number; easing: string; fade: boolean }
    ): Promise<void> {
        if (typeof element.animate !== 'function') return Promise.resolve();

        const startOpacity = parseFloat(getComputedStyle(element).opacity);
        const visibleOpacity = Number.isFinite(startOpacity) ? startOpacity : 1;

        const animation = element.animate(
            [
                { transform: `translate3d(${from.x}px, ${from.y}px, 0)`, opacity: visibleOpacity },
                {
                    transform: `translate3d(${to.x}px, ${to.y}px, 0)`,
                    opacity: options.fade ? 0 : visibleOpacity
                }
            ],
            {
                duration: options.duration,
                easing: options.easing,
                fill: 'forwards'
            }
        );

        return animation.finished.then(
            () => undefined,
            () => undefined
        );
    }
}
