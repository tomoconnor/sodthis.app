/** Drag anywhere with a finger or mouse; reports the pointer's screen x while held. */
export function trackDrag(el: HTMLElement, onDrag: (clientX: number) => void): void {
  let active: number | null = null;
  el.addEventListener('pointerdown', (e) => {
    if (active !== null || e.button !== 0) return;
    active = e.pointerId;
    el.setPointerCapture(e.pointerId);
    onDrag(e.clientX);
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
