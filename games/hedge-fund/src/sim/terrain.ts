import { CELL } from './constants';
import type { Level, Rect } from './level';

export const OPEN = 0;
export const RAIL = 1;
export const HEDGE = 2;

/** The static grid of railings plus the destructible hedge cells. */
export class Terrain {
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly length: number;
  readonly kind: Uint8Array;
  readonly hp: Float64Array;
  readonly maxHp: Float64Array;
  /**
   * Open cells directly below a railing, down to the cannon. Launched soldiers
   * may leave these but not enter them, so a jam cannot spill into another lane.
   */
  readonly guard: Uint8Array;
  /** Bumped when any cell breaks: flow fields are stale. */
  version = 0;

  constructor(level: Level) {
    this.width = level.field.width;
    this.length = level.field.length;
    this.cols = Math.round(this.width / CELL);
    this.rows = Math.round(this.length / CELL);
    const n = this.cols * this.rows;
    this.kind = new Uint8Array(n);
    this.hp = new Float64Array(n);
    this.maxHp = new Float64Array(n);
    for (const r of level.rails) this.fill(r, RAIL, 0);
    for (const h of level.hedges) this.fill(h, HEDGE, h.health);
    this.guard = new Uint8Array(n);
    for (let c = n - this.cols - 1; c >= 0; c--) {
      const above = c + this.cols;
      if (this.kind[c] === OPEN && (this.kind[above] === RAIL || this.guard[above])) this.guard[c] = 1;
    }
  }

  private fill(r: Rect, kind: number, hp: number): void {
    const x0 = Math.round(r.x / CELL);
    const y0 = Math.round(r.y / CELL);
    const x1 = Math.round((r.x + r.w) / CELL);
    const y1 = Math.round((r.y + r.h) / CELL);
    for (let cy = y0; cy < y1; cy++) {
      for (let cx = x0; cx < x1; cx++) {
        const c = cy * this.cols + cx;
        this.kind[c] = kind;
        this.hp[c] = hp;
        this.maxHp[c] = hp;
      }
    }
  }

  /** Cell containing a point, clamped to the field. */
  cellAt(x: number, y: number): number {
    let cx = Math.floor(x / CELL);
    let cy = Math.floor(y / CELL);
    if (cx < 0) cx = 0;
    else if (cx >= this.cols) cx = this.cols - 1;
    if (cy < 0) cy = 0;
    else if (cy >= this.rows) cy = this.rows - 1;
    return cy * this.cols + cx;
  }

  /** Returns true if this blow broke the cell. */
  damage(cell: number, amount: number): boolean {
    if (this.kind[cell] !== HEDGE) return false;
    this.hp[cell] -= amount;
    if (this.hp[cell] > 0) return false;
    this.hp[cell] = 0;
    this.kind[cell] = OPEN;
    this.version++;
    return true;
  }
}
