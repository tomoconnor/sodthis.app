/**
 * Drag anywhere with a finger or mouse; reports the pointer's screen x while held.
 * The newest press always takes over: phones can swallow a release during system
 * gestures, and waiting for it would leave the cannon stuck for good.
 */
export function trackDrag(el: HTMLElement, onDrag: (clientX: number) => void): void {
  let active: number | null = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    active = e.pointerId;
    onDrag(e.clientX);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; its position still counted.
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === active) onDrag(e.clientX);
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId === active) active = null;
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
