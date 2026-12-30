import { ALIGN_ASSIST, UNITS_PER_CELL as U } from './constants';

/** True when a block's cells, from (cx, cy) spanning (cw, ch), are all free. */
export type FreeTest = (cx: number, cy: number, cw: number, ch: number) => boolean;

export interface Point {
  x: number;
  y: number;
}

/** Less than one cell, so a single step can enter at most one new row or column. */
const MAX_STEP = U >> 1;

/** Moves along one axis by |delta| < U, stopping flush against any obstacle. */
function slide(p: Point, w: number, h: number, horizontal: boolean, delta: number, free: FreeTest): void {
  if (delta === 0) return;
  const from = horizontal ? p.x : p.y;
  const to = from + delta;
  const x = horizontal ? to : p.x;
  const y = horizontal ? p.y : to;
  const cx = Math.floor(x / U);
  const cy = Math.floor(y / U);
  const clear = free(cx, cy, Math.ceil(x / U) + w - cx, Math.ceil(y / U) + h - cy);
  const end = clear ? to : (delta > 0 ? Math.ceil(from / U) : Math.floor(from / U)) * U;
  if (horizontal) p.x = end;
  else p.y = end;
}

function slideBy(p: Point, w: number, h: number, horizontal: boolean, delta: number, free: FreeTest): void {
  let left = delta;
  while (left !== 0) {
    const step = Math.max(-MAX_STEP, Math.min(MAX_STEP, left));
    const before = horizontal ? p.x : p.y;
    slide(p, w, h, horizontal, step, free);
    if ((horizontal ? p.x : p.y) - before !== step) return;
    left -= step;
  }
}

const distance = (p: Point, tx: number, ty: number): number => Math.abs(tx - p.x) + Math.abs(ty - p.y);

/**
 * Sweeps a w x h block from `from` towards (tx, ty) and returns where it ends up.
 *
 * Every accepted step gets strictly closer to the target, so this terminates,
 * and holding the finger still never makes the block jitter.
 */
export function sweep(from: Point, w: number, h: number, tx: number, ty: number, free: FreeTest): Point {
  const p = { x: from.x, y: from.y };
  for (;;) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const far = Math.max(Math.abs(dx), Math.abs(dy));
    if (far === 0) return p;
    const scale = Math.min(1, MAX_STEP / far);
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const before = distance(p, tx, ty);

    // The dominant axis first, then the other, so a blocked axis never stops the free one.
    const main = Math.trunc((horizontal ? dx : dy) * scale);
    // Rounded away from zero, or the last unit of a slow slide would never be made up.
    const side = horizontal ? dy : dx;
    const cross = Math.sign(side) * Math.ceil(Math.abs(side) * scale);
    const mainBefore = horizontal ? p.x : p.y;
    slide(p, w, h, horizontal, main, free);
    const blocked = (horizontal ? p.x : p.y) === mainBefore;

    if (blocked) {
      // Nearly lined up with a gap? Line up and enter it, if that is a net gain.
      const at = horizontal ? p.y : p.x;
      const shift = Math.round(at / U) * U - at;
      if (shift !== 0 && Math.abs(shift) <= ALIGN_ASSIST) {
        const q = { x: p.x, y: p.y };
        slideBy(q, w, h, !horizontal, shift, free);
        const reach = horizontal ? dx : dy;
        slideBy(q, w, h, horizontal, Math.max(-U, Math.min(U, reach)), free);
        if (distance(q, tx, ty) < before) {
          p.x = q.x;
          p.y = q.y;
          continue;
        }
      }
    }
    slide(p, w, h, !horizontal, cross, free);
    if (distance(p, tx, ty) >= before) return p;
  }
}
