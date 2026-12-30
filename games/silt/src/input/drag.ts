import { UNITS_PER_CELL as U, type History, type Sim } from '../sim';

/** A touch this close to a block, in cells, still picks it up. */
const REACH = 0.3;

function nearestBlock(sim: Sim, x: number, y: number): number {
  let best = -1;
  let bestDistance = REACH;
  sim.level.blocks.forEach(({ w, h }, b) => {
    if (!sim.alive[b]) return;
    const dx = Math.max(sim.blockX[b] - x, 0, x - sim.blockX[b] - w);
    const dy = Math.max(sim.blockY[b] - y, 0, y - sim.blockY[b] - h);
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance) {
      best = b;
      bestDistance = distance;
    }
  });
  return best;
}

export interface DragOptions {
  canvas: HTMLCanvasElement;
  sim: Sim;
  history: History;
  toBoard(clientX: number, clientY: number): { x: number; y: number };
  onChange(): void;
}

/** Turns touch and mouse drags into sim calls, and keeps the page itself still. */
export function attachDrag({ canvas, sim, history, toBoard, onChange }: DragOptions): void {
  let pointer = -1;
  let offsetX = 0;
  let offsetY = 0;

  const moveTo = (e: PointerEvent): void => {
    const p = toBoard(e.clientX, e.clientY);
    sim.dragTo((p.x - offsetX) * U, (p.y - offsetY) * U);
  };

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (pointer !== -1 || e.button !== 0) return;
    const p = toBoard(e.clientX, e.clientY);
    const block = nearestBlock(sim, p.x, p.y);
    if (block === -1 || !history.grab(block)) return;
    pointer = e.pointerId;
    offsetX = p.x - sim.blockX[block];
    offsetY = p.y - sim.blockY[block];
    canvas.setPointerCapture(pointer);
    onChange();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    // The points between frames matter: they are how a quick drag gets round a corner.
    const points = e.getCoalescedEvents?.() ?? [];
    for (const point of points) moveTo(point);
    moveTo(e);
    onChange();
  });

  const end = (e: PointerEvent): void => {
    if (e.pointerId !== pointer) return;
    pointer = -1;
    history.release();
    onChange();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);

  // iOS Safari ignores some of the CSS and viewport settings that cover this elsewhere.
  const block = (e: Event): void => e.preventDefault();
  document.addEventListener('touchmove', block, { passive: false });
  document.addEventListener('gesturestart', block);
  document.addEventListener('dblclick', block);
  canvas.addEventListener('contextmenu', block);
}
