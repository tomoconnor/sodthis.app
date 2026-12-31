import {
  COLORS,
  DRAIN_INTERVAL,
  GRAINS_PER_CELL as G,
  STRAY_FRACTION,
  SWEEP_SHIFT,
  UNITS_PER_CELL as U,
} from './constants';
import { sweep, type FreeTest } from './drag';
import type { LevelDef, SimListener, Snapshot } from './types';

const SWEEP_MASK = (1 << SWEEP_SHIFT) - 1;

/**
 * The whole game state and its rules. Deterministic: the same level and the same
 * calls in the same order always give the same state.
 *
 * Once settled, `step` does nothing at all, so waiting cannot change an outcome.
 */
export class Sim {
  readonly level: LevelDef;
  tick = 0;
  /** Board cell of each block. While a block is held, this is where it was picked up. */
  readonly blockX: Int32Array;
  readonly blockY: Int32Array;
  readonly fill: Int32Array;
  readonly alive: Uint8Array;
  /** Grains carried off by popped blocks, indexed by colour byte. */
  readonly popped: Int32Array;
  /** One array per tray, row-major. */
  readonly sand: Uint8Array[];
  /** The block being dragged, or -1. */
  held = -1;
  /** Position of the held block, in units of 1/UNITS_PER_CELL. */
  heldX = 0;
  heldY = 0;

  private sweep = false;
  private rng: number;
  private settled = false;
  /** Cells no block may ever enter: walls and trays. */
  private readonly solid: Uint8Array;

  constructor(level: LevelDef) {
    this.level = level;
    this.rng = level.seed >>> 0;
    this.blockX = Int32Array.from(level.blocks, (b) => b.x);
    this.blockY = Int32Array.from(level.blocks, (b) => b.y);
    this.fill = new Int32Array(level.blocks.length);
    this.alive = new Uint8Array(level.blocks.length).fill(1);
    this.popped = new Int32Array(COLORS.length + 1);
    this.sand = level.trays.map((t) => t.sand.slice());
    this.solid = level.walls.slice();
    for (const t of level.trays) {
      for (let y = t.y; y < t.y + t.h; y++) {
        this.solid.fill(1, y * level.cols + t.x, y * level.cols + t.x + t.w);
      }
    }
    this.settled = this.computeSettled();
  }

  /** True when no grain can move and no block can drain. */
  isSettled(): boolean {
    return this.settled;
  }

  /**
   * The optional "sweep" rule. When a colour is down to its last block and that
   * block is nearly full, the remaining grains fly to it from wherever they are.
   * Off by default. It is a setting, not game state, so undo leaves it alone.
   */
  get sweeping(): boolean {
    return this.sweep;
  }

  set sweeping(on: boolean) {
    this.sweep = on;
    this.settled = this.computeSettled();
  }

  isWon(): boolean {
    return this.alive.every((a) => a === 0);
  }

  // ---- Time ----

  /** Advances one fixed tick. Returns false if the sim was already settled. */
  step(listener?: SimListener): boolean {
    if (this.settled) return false;
    this.tick++;
    let drained = this.drain(listener);
    if (this.sweep && this.sweepStrays(listener)) drained = true;
    const moved = this.fall();
    if (!drained && !moved) this.settled = this.computeSettled();
    return true;
  }

  /** Runs until settled. Returns false if `maxTicks` passed first. */
  settle(maxTicks = 100_000, listener?: SimListener): boolean {
    for (let i = 0; i < maxTicks && !this.settled; i++) this.step(listener);
    return this.settled;
  }

  /** mulberry32 */
  private random(): number {
    this.rng = (this.rng + 0x6d2b79f5) >>> 0;
    let t = this.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Moves every loose grain at most one row down. Returns whether any moved. */
  private fall(): boolean {
    let any = false;
    for (let i = 0; i < this.sand.length; i++) {
      const sand = this.sand[i];
      const w = this.level.trays[i].w * G;
      const h = this.level.trays[i].h * G;
      // From the bottom up, so a grain that drops lands in a row already done.
      for (let y = h - 2; y >= 0; y--) {
        const row = y * w;
        let bits = this.random();
        let bitsLeft = 31;
        // Scan order decides who wins a contested gap, so it is random per row.
        const reverse = (bits & 1) === 1;
        for (let n = 0; n < w; n++) {
          const x = reverse ? w - 1 - n : n;
          const from = row + x;
          const color = sand[from];
          if (color === 0) continue;
          const below = from + w;
          let to = -1;
          if (sand[below] === 0) {
            to = below;
          } else {
            const left = x > 0 && sand[below - 1] === 0;
            const right = x < w - 1 && sand[below + 1] === 0;
            if (left && right) {
              if (bitsLeft === 0) {
                bits = this.random();
                bitsLeft = 31;
              }
              bits >>>= 1;
              bitsLeft--;
              to = (bits & 1) === 0 ? below - 1 : below + 1;
            } else if (left) {
              to = below - 1;
            } else if (right) {
              to = below + 1;
            }
          }
          if (to >= 0) {
            sand[to] = color;
            sand[from] = 0;
            any = true;
          }
        }
      }
    }
    return any;
  }

  /** Lets parked blocks take matching grains from the bottom row above them. */
  private drain(listener?: SimListener): boolean {
    if (this.tick % DRAIN_INTERVAL !== 0) return false;
    let any = false;
    for (let b = 0; b < this.alive.length; b++) {
      if (!this.canCollect(b)) continue;
      const { color } = this.level.blocks[b];
      for (let t = 0; t < this.sand.length && this.alive[b]; t++) {
        const span = this.overlap(b, t);
        if (!span) continue;
        const sand = this.sand[t];
        const base = sand.length - this.level.trays[t].w * G;
        for (let x = span[0]; x < span[1]; x++) {
          if (sand[base + x] !== color) continue;
          sand[base + x] = 0;
          any = true;
          listener?.onDrain?.(b, t, x, color);
          if (this.collect(b, listener)) break;
        }
      }
    }
    return any;
  }

  /** Adds one grain to a block. Returns whether that filled it. */
  private collect(b: number, listener?: SimListener): boolean {
    const { color, capacity } = this.level.blocks[b];
    if (++this.fill[b] < capacity) return false;
    this.alive[b] = 0;
    this.popped[color] += capacity;
    listener?.onPop?.(b);
    return true;
  }

  private sweepStrays(listener?: SimListener): boolean {
    let any = false;
    for (let b = 0; b < this.alive.length; b++) {
      if (!this.callsStrays(b)) continue;
      const { color } = this.level.blocks[b];
      for (let t = 0; t < this.sand.length && this.alive[b]; t++) {
        const sand = this.sand[t];
        for (let i = 0; i < sand.length; i++) {
          if (sand[i] !== color || (this.random() & SWEEP_MASK) !== 0) continue;
          sand[i] = 0;
          any = true;
          listener?.onSweep?.(b, t, i, color);
          if (this.collect(b, listener)) break;
        }
      }
    }
    return any;
  }

  /** Whether the sweep rule applies to a block. If so, its missing grains are all still in trays. */
  private callsStrays(b: number): boolean {
    if (!this.sweep || !this.canCollect(b)) return false;
    const { color, capacity } = this.level.blocks[b];
    if (capacity - this.fill[b] > capacity * STRAY_FRACTION) return false;
    return !this.level.blocks.some((other, i) => i !== b && this.alive[i] === 1 && other.color === color);
  }

  private canCollect(b: number): boolean {
    return this.alive[b] === 1 && b !== this.held;
  }

  /** Tray columns [from, to) directly above block b, or null if it is not touching the floor. */
  overlap(b: number, t: number): [number, number] | null {
    const tray = this.level.trays[t];
    if (this.blockY[b] !== tray.y + tray.h) return null;
    const from = Math.max(this.blockX[b], tray.x) - tray.x;
    const to = Math.min(this.blockX[b] + this.level.blocks[b].w, tray.x + tray.w) - tray.x;
    return from < to ? [from * G, to * G] : null;
  }

  private computeSettled(): boolean {
    for (let b = 0; b < this.alive.length; b++) if (this.callsStrays(b)) return false;
    for (let i = 0; i < this.sand.length; i++) {
      const sand = this.sand[i];
      const w = this.level.trays[i].w * G;
      const last = sand.length - w;
      for (let p = 0; p < last; p++) {
        if (sand[p] === 0) continue;
        const x = p % w;
        const below = p + w;
        if (sand[below] === 0) return false;
        if (x > 0 && sand[below - 1] === 0) return false;
        if (x < w - 1 && sand[below + 1] === 0) return false;
      }
      for (let b = 0; b < this.alive.length; b++) {
        if (!this.canCollect(b)) continue;
        const span = this.overlap(b, i);
        if (span && sand.subarray(last + span[0], last + span[1]).includes(this.level.blocks[b].color)) {
          return false;
        }
      }
    }
    return true;
  }

  // ---- Moving blocks ----

  /** The living block covering a board cell, or -1. A held block is not found. */
  blockAt(cx: number, cy: number): number {
    for (let b = 0; b < this.alive.length; b++) {
      if (!this.canCollect(b)) continue;
      const { w, h } = this.level.blocks[b];
      const x = this.blockX[b];
      const y = this.blockY[b];
      if (cx >= x && cx < x + w && cy >= y && cy < y + h) return b;
    }
    return -1;
  }

  /** Whether a rectangle of cells is on the board and clear of everything but `ignore`. */
  isFree(cx: number, cy: number, cw: number, ch: number, ignore: number): boolean {
    const { cols, rows, blocks } = this.level;
    if (cx < 0 || cy < 0 || cx + cw > cols || cy + ch > rows) return false;
    for (let y = cy; y < cy + ch; y++) {
      for (let x = cx; x < cx + cw; x++) if (this.solid[y * cols + x]) return false;
    }
    for (let b = 0; b < this.alive.length; b++) {
      if (b === ignore || !this.alive[b]) continue;
      const x = this.blockX[b];
      const y = this.blockY[b];
      if (cx < x + blocks[b].w && x < cx + cw && cy < y + blocks[b].h && y < cy + ch) return false;
    }
    return true;
  }

  /** Picks a block up, which stops it draining. */
  grab(b: number): boolean {
    if (this.held !== -1 || !this.alive[b]) return false;
    this.held = b;
    this.heldX = this.blockX[b] * U;
    this.heldY = this.blockY[b] * U;
    return true;
  }

  /** Drags the held block towards a position given in drag units. */
  dragTo(x: number, y: number): void {
    if (this.held === -1) return;
    const b = this.held;
    const { w, h } = this.level.blocks[b];
    const free: FreeTest = (cx, cy, cw, ch) => this.isFree(cx, cy, cw, ch, b);
    const end = sweep({ x: this.heldX, y: this.heldY }, w, h, Math.round(x), Math.round(y), free);
    this.heldX = end.x;
    this.heldY = end.y;
  }

  /**
   * Snaps the held block to the nearest cell. Every cell it could round to is one
   * it already touches, so that cell is always free. Returns whether it moved.
   */
  release(): boolean {
    if (this.held === -1) return false;
    const b = this.held;
    const x = Math.round(this.heldX / U);
    const y = Math.round(this.heldY / U);
    const moved = x !== this.blockX[b] || y !== this.blockY[b];
    this.blockX[b] = x;
    this.blockY[b] = y;
    this.held = -1;
    this.heldX = 0;
    this.heldY = 0;
    this.settled = this.computeSettled();
    return moved;
  }

  // ---- State as a value ----

  /** Pass an earlier snapshot of this same run to share its sand if no tick has passed since. */
  snapshot(base?: Snapshot): Snapshot {
    return {
      tick: this.tick,
      rng: this.rng,
      settled: this.settled,
      sweep: this.sweep,
      held: this.held,
      heldX: this.heldX,
      heldY: this.heldY,
      blockX: this.blockX.slice(),
      blockY: this.blockY.slice(),
      fill: this.fill.slice(),
      alive: this.alive.slice(),
      popped: this.popped.slice(),
      sand: base && base.tick === this.tick ? base.sand : this.sand.map((s) => s.slice()),
    };
  }

  restore(s: Snapshot): void {
    this.tick = s.tick;
    this.rng = s.rng;
    this.settled = s.settled;
    this.held = s.held;
    this.heldX = s.heldX;
    this.heldY = s.heldY;
    this.blockX.set(s.blockX);
    this.blockY.set(s.blockY);
    this.fill.set(s.fill);
    this.alive.set(s.alive);
    this.popped.set(s.popped);
    s.sand.forEach((sand, i) => this.sand[i].set(sand));
    // The sweep setting may have changed since the snapshot was taken.
    if (s.sweep !== this.sweep) this.settled = this.computeSettled();
  }

  /** Hash of the complete state (FNV-1a), for checking determinism. */
  hash(): string {
    let h = 0x811c9dc5;
    const add = (n: number): void => {
      for (let shift = 0; shift < 32; shift += 8) h = Math.imul(h ^ ((n >>> shift) & 255), 0x01000193);
    };
    [this.tick, this.rng, this.sweep ? 1 : 0, this.settled ? 1 : 0, this.held, this.heldX, this.heldY].forEach(add);
    for (const list of [this.blockX, this.blockY, this.fill, this.popped]) list.forEach(add);
    this.alive.forEach(add);
    for (const sand of this.sand) {
      for (let i = 0; i < sand.length; i++) h = Math.imul(h ^ sand[i], 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
}
