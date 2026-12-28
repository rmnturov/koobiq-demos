import { type DestroyRef } from '@angular/core';

const HOLD_DELAY = 300;
const HOLD_TOLERANCE = 8;

interface TouchDragCallbacks {
    start(origin: Touch, current: Touch): void;
    move(touch: Touch): void;
    drop(touch: Touch): void;
    cancel(): void;
}

interface TouchSession {
    origin: Touch;
    current: Touch;
    callbacks: TouchDragCallbacks;
    timer: number;
    dragging: boolean;
    moved: boolean;
}

export class TouchDrag {
    private session: TouchSession | null = null;

    constructor(host: HTMLElement, destroyRef: DestroyRef) {
        // Register before the gesture starts so Safari can deliver cancelable touch moves.
        host.addEventListener('touchmove', this.onMove, { passive: false });
        host.addEventListener('contextmenu', this.onContextMenu);
        destroyRef.onDestroy(() => {
            this.stop();
            host.removeEventListener('touchmove', this.onMove);
            host.removeEventListener('contextmenu', this.onContextMenu);
        });
    }

    get tracking(): boolean {
        return this.session !== null;
    }

    start(event: TouchEvent, callbacks: TouchDragCallbacks): void {
        if (this.session || event.touches.length !== 1) return;

        const origin = event.touches[0];
        const timer = window.setTimeout(() => {
            const session = this.session;
            if (!session) return;
            session.dragging = true;
            callbacks.start(origin, session.current);
        }, HOLD_DELAY);
        this.session = { origin, current: origin, callbacks, timer, dragging: false, moved: false };
        window.addEventListener('touchstart', this.onAdditionalTouch);
        window.addEventListener('touchend', this.onEnd, { passive: false });
        window.addEventListener('touchcancel', this.cancel);
        window.addEventListener('scroll', this.onScroll, true);
        window.addEventListener('blur', this.cancel);
    }

    stop(): void {
        if (!this.session) return;
        window.clearTimeout(this.session.timer);
        this.session = null;
        window.removeEventListener('touchstart', this.onAdditionalTouch);
        window.removeEventListener('touchend', this.onEnd);
        window.removeEventListener('touchcancel', this.cancel);
        window.removeEventListener('scroll', this.onScroll, true);
        window.removeEventListener('blur', this.cancel);
    }

    private readonly onMove = (event: TouchEvent): void => {
        const session = this.session;
        if (!session) return;
        const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === session.origin.identifier);
        if (!touch) return;

        if (!event.cancelable || (!session.dragging && this.movedBeyondTolerance(session.origin, touch))) {
            this.cancel();
            return;
        }

        if (session.dragging) {
            event.preventDefault();
            session.moved ||= this.changedPosition(session.current, touch);
            session.callbacks.move(touch);
        }
        session.current = touch;
    };

    private readonly onEnd = (event: TouchEvent): void => {
        const session = this.session;
        if (!session) return;
        const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === session.origin.identifier);
        if (!touch) return;

        this.stop();
        if (!session.dragging) return;
        if (event.cancelable) event.preventDefault();
        if (session.moved || this.changedPosition(session.current, touch)) session.callbacks.drop(touch);
        else session.callbacks.cancel();
    };

    private readonly onAdditionalTouch = (event: TouchEvent): void => {
        if (event.touches.length > 1) this.cancel();
    };

    private readonly onScroll = (): void => {
        if (!this.session?.dragging) this.stop();
    };

    private readonly onContextMenu = (event: Event): void => {
        if (this.session) event.preventDefault();
    };

    private readonly cancel = (): void => {
        const session = this.session;
        this.stop();
        if (session?.dragging) session.callbacks.cancel();
    };

    private movedBeyondTolerance(origin: Touch, current: Touch): boolean {
        return Math.hypot(current.clientX - origin.clientX, current.clientY - origin.clientY) > HOLD_TOLERANCE;
    }

    private changedPosition(previous: Touch, current: Touch): boolean {
        return previous.clientX !== current.clientX || previous.clientY !== current.clientY;
    }
}
