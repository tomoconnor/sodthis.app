export interface AimHandlers {
  /** Called while the pointer is held, in client coordinates. */
  drag(clientX: number, clientY: number): void;
  release(clientX: number, clientY: number): void;
  cancel(): void;
}

/**
 * Drag to aim, let go to fire, with touch or mouse. The newest press always takes
 * over: phones can swallow a release during system gestures.
 */
export function trackAim(el: HTMLElement, on: AimHandlers): void {
  let active: number | null = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    active = e.pointerId;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; a later press will take over.
    }
    on.drag(e.clientX, e.clientY);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === active) on.drag(e.clientX, e.clientY);
  });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== active) return;
    active = null;
    on.release(e.clientX, e.clientY);
  });
  el.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== active) return;
    active = null;
    on.cancel();
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
