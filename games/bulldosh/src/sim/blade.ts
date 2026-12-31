import {
  BLADE_CURL,
  BLADE_REACH,
  BLADE_THICK,
  CELL_CAP,
  HULL_BACK,
  HULL_HALF,
  MAGNET_AHEAD,
  MAGNET_DEPTH,
  TURN_GRIP,
  WING_BASE,
  WING_THICK,
} from './constants';
import { MoveKind, type Field } from './field';
import type { Rng } from './rng';
import type { DozerStats } from './types';

export interface Pose {
  readonly x: number;
  readonly z: number;
  /** Heading, as a unit vector. */
  readonly hx: number;
  readonly hz: number;
}

const enum Part {
  Hull,
  Blade,
  Wing,
}

/** How far ahead of the hull's middle the blade's face is, `u` cells along it. */
export const faceAt = (u: number, width: number): number => {
  const across = (2 * u) / width;
  return BLADE_REACH + BLADE_CURL * across * across;
};

export const wingReach = (stats: DozerStats): number => BLADE_REACH + Math.max(WING_BASE, stats.plates);

/**
 * Height at which a pushed heap stands without sliding: as high as the blade holds near its face, then one lower for
 * each cell ahead. Past the tips of the blade's ends nothing holds its sides either, so it tapers there too.
 */
function heapShape(u: number, v: number, stats: DozerStats, hold: number): number {
  const front = hold - Math.max(0, Math.floor(v - faceAt(u, stats.width) - stats.plates));
  const held = Math.max(0, Math.floor(wingReach(stats) - v + 0.5));
  return Math.min(front, Math.floor(stats.width / 2 - Math.abs(u)) + 1 + held);
}

/** Furthest any part of the dozer is from its middle. */
export const sweepRadius = (stats: DozerStats): number => {
  const side = stats.width / 2 + WING_THICK;
  const ahead = wingReach(stats);
  return Math.sqrt(side * side + ahead * ahead);
};

/** The cells under the dozer, and the rules for clearing them. */
export class Sweeper {
  private cells: number[] = [];
  private parts: Part[] = [];
  /** `stamp[c] === stampId` when `c` is under the pose being tried. */
  private readonly stamp: Uint32Array;
  private stampId = 0;
  /** Cells currently marked as occupied in the field. */
  private held: number[] = [];

  constructor(
    private readonly field: Field,
    private readonly rng: Rng,
  ) {
    this.stamp = new Uint32Array(field.w * field.h);
  }

  private trace(p: Pose, stats: DozerStats, lifted: boolean): void {
    const { w, h, solid } = this.field;
    this.cells.length = 0;
    this.parts.length = 0;
    this.stampId++;
    const r = sweepRadius(stats) + 1;
    const half = stats.width / 2;
    const back = BLADE_REACH - BLADE_THICK;
    const tip = wingReach(stats);
    const x1 = Math.min(w - 1, Math.floor(p.x + r));
    const z1 = Math.min(h - 1, Math.floor(p.z + r));
    for (let z = Math.max(0, Math.floor(p.z - r)); z <= z1; z++) {
      for (let x = Math.max(0, Math.floor(p.x - r)); x <= x1; x++) {
        const dx = x + 0.5 - p.x;
        const dz = z + 0.5 - p.z;
        const v = dx * p.hx + dz * p.hz;
        const u = dz * p.hx - dx * p.hz;
        const side = Math.abs(u);
        let part: Part;
        if (side <= HULL_HALF && v >= -HULL_BACK && v < back) part = Part.Hull;
        else if (lifted || v < back) continue;
        else if (side <= half && v <= faceAt(u, stats.width)) part = Part.Blade;
        else if (side > half && side <= half + WING_THICK && v <= tip) part = Part.Wing;
        else continue;
        const c = z * w + x;
        if (solid[c]) continue;
        this.stamp[c] = this.stampId;
        this.cells.push(c);
        this.parts.push(part);
      }
    }
  }

  /** The cell at `u` across and `v` ahead of the dozer's middle, or -1 if it is off the map or under the dozer. */
  private at(p: Pose, u: number, v: number): number {
    const x = Math.floor(p.x + p.hx * v - p.hz * u);
    const z = Math.floor(p.z + p.hz * v + p.hx * u);
    if (x < 0 || z < 0 || x >= this.field.w || z >= this.field.h) return -1;
    const c = z * this.field.w + x;
    return this.stamp[c] === this.stampId ? -1 : c;
  }

  /** Moves up to `n` gems from `from` to `to`, a cell of the heap, without piling it higher than its shape. Returns how many went. */
  private heapUp(p: Pose, stats: DozerStats, from: number, to: number, n: number, hold: number): number {
    if (to < 0 || to === from) return 0;
    // Judge the cell by its own middle. The point aimed for can be most of a cell away, which on a slant would
    // overfill the edges and make the load leak in some directions but not others.
    const dx = (to % this.field.w) + 0.5 - p.x;
    const dz = Math.floor(to / this.field.w) + 0.5 - p.z;
    const u = dz * p.hx - dx * p.hz;
    const v = dx * p.hx + dz * p.hz;
    const moved = Math.min(n, this.field.room(to, heapShape(u, v, stats, hold)));
    this.field.move(from, to, moved, MoveKind.Push);
    return moved;
  }

  /** Moves as many of `from`'s gems to `to` as fit under `limit`. */
  private shift(from: number, to: number, limit: number, kind: MoveKind): void {
    if (to < 0) return;
    this.field.move(from, to, Math.min(this.field.total[from], this.field.room(to, limit)), kind);
  }

  /**
   * Moves every gem under pose `p`, reached from pose `from`, out of the way. `hold` is how high gems may stack against the blade and `turn`
   * is the sign of any rotation. Returns false, changing nothing, if gems under the blade have nowhere to go.
   */
  sweep(from: Pose, p: Pose, stats: DozerStats, lifted: boolean, hold: number, turn: number, tick: number): boolean {
    this.trace(p, stats, lifted);
    const { field, cells, parts } = this;
    let any = false;
    for (let i = 0; i < cells.length && !any; i++) any = field.total[cells[i]] > 0;
    const dragging = turn !== 0 && !lifted;
    if (!any && !dragging) return true;
    return field.tryMoves(() => {
      if (dragging) this.dragHeap(from, p, stats, hold, turn);
      for (let k = 0; k < cells.length; k++) {
        const i = tick & 1 ? cells.length - 1 - k : k;
        const c = cells[i];
        if (field.total[c] === 0) continue;
        const dx = (c % field.w) + 0.5 - p.x;
        const dz = Math.floor(c / field.w) + 0.5 - p.z;
        const v = dx * p.hx + dz * p.hz;
        const u = dz * p.hx - dx * p.hz;
        if (parts[i] === Part.Blade) {
          this.pushBlade(p, stats, c, u, v, hold, tick);
          if (field.total[c] > 0) return false;
        } else if (parts[i] === Part.Wing) {
          this.pushWing(p, stats, c, u, v, hold, turn);
        } else {
          this.pushHull(p, c, u, v);
        }
      }
      return true;
    });
  }

  private pushBlade(p: Pose, stats: DozerStats, c: number, u: number, v: number, hold: number, tick: number): void {
    const { field } = this;
    // Forward over the heap to the first place it is lower than its natural shape. Stacking everything on the nearest
    // cell instead would keep setting off slides, and most of the load would leak away.
    const face = Math.max(v, faceAt(u, stats.width)) + 0.6;
    for (let k = 0; k < hold + stats.plates; k++) {
      this.heapUp(p, stats, c, this.at(p, u, face + k), field.total[c], hold);
      if (field.total[c] === 0) return;
    }
    // Then sideways to any low spot in the heap, nearest first. Without this, moments when one column is a gem short
    // of room would shed gems for good, and driving on a slant would slowly empty the blade.
    const near = u > 0 ? 1 : u < 0 ? -1 : tick & 1 ? 1 : -1;
    for (let k = 0; k < hold + stats.plates; k++) {
      for (let across = 0.7; across < stats.width; across += 0.7) {
        for (const side of [near, -near]) {
          const uu = u + side * across;
          if (Math.abs(uu) > stats.width / 2) continue;
          this.heapUp(p, stats, c, this.at(p, uu, faceAt(uu, stats.width) + 0.6 + k), field.total[c], hold);
          if (field.total[c] === 0) return;
        }
      }
    }
    // The blade is full: the rest falls off the nearer end.
    for (const side of [near, -near]) {
      this.spill(p, stats, c, side);
      if (field.total[c] === 0) return;
    }
  }

  /** Pulls gems that the turn would leave behind back into the heap, on whichever side has room. */
  private dragHeap(from: Pose, p: Pose, stats: DozerStats, hold: number, turn: number): void {
    const { field } = this;
    const { w, h } = field;
    const half = stats.width / 2;
    const near = BLADE_REACH + 0.5;
    const far = BLADE_REACH + BLADE_CURL + hold + stats.plates;
    const trailing = turn > 0 ? -1 : 1;
    const r = Math.sqrt((half + 2) * (half + 2) + far * far);
    const x1 = Math.min(w - 1, Math.floor(p.x + r));
    const z1 = Math.min(h - 1, Math.floor(p.z + r));
    for (let z = Math.max(0, Math.floor(p.z - r)); z <= z1; z++) {
      for (let x = Math.max(0, Math.floor(p.x - r)); x <= x1; x++) {
        const c = z * w + x;
        if (field.total[c] === 0 || this.stamp[c] === this.stampId) continue;
        const dx = x + 0.5 - p.x;
        const dz = z + 0.5 - p.z;
        const out = (dz * p.hx - dx * p.hz) * trailing - half;
        const v = dx * p.hx + dz * p.hz;
        // Just past the trailing edge, counting gems that have only now started to slide off it.
        if (out <= 0 || out > 1.5 || v < near || v > far) continue;
        if (((z + 0.5 - from.z) * from.hx - (x + 0.5 - from.x) * from.hz) * trailing > half + 1) continue;
        let n = 0;
        for (let i = field.total[c]; i > 0; i--) if (this.rng.below(1024) < TURN_GRIP * 1024) n++;
        this.pullIn(p, stats, c, n, trailing, v, hold);
      }
    }
  }

  /** Slides up to `n` gems from `c` across the heap from one side, into the first places with room, then nearer the face. */
  private pullIn(p: Pose, stats: DozerStats, c: number, n: number, side: number, v: number, hold: number): void {
    const half = stats.width / 2;
    for (let back = 0; n > 0 && back < v - BLADE_REACH; back++) {
      for (let u = half - 0.5; n > 0 && u > -half; u--) {
        const vv = Math.max(v - back, faceAt(u, stats.width) + 0.6);
        n -= this.heapUp(p, stats, c, this.at(p, u * side, vv), n, hold);
      }
    }
  }

  /** Rolls what is left in `c` off one front corner of the blade, on to the lowest ground there. Driving past leaves it as a trail. */
  private spill(p: Pose, stats: DozerStats, c: number, side: number): void {
    const { field } = this;
    while (field.total[c] > 0) {
      let best = -1;
      let lowest = Infinity;
      for (let j = 0; j < 12; j++) {
        const to = this.at(
          p,
          side * (stats.width / 2 + WING_THICK + 0.7 + (j % 3)),
          wingReach(stats) + 2 - (j >> 2) * 1.3,
        );
        if (to < 0 || field.room(to, CELL_CAP) === 0) continue;
        const height = field.pit[to] ? -1 : field.total[to] + field.ground[to];
        if (height >= lowest) continue;
        lowest = height;
        best = to;
      }
      if (best < 0) return;
      field.move(c, best, 1, MoveKind.Spill);
    }
  }

  /** The ends of the blade scoop gems in, or knock them away when swinging outwards. They never stop the dozer. */
  private pushWing(p: Pose, stats: DozerStats, c: number, u: number, v: number, hold: number, turn: number): void {
    const side = u > 0 ? 1 : -1;
    const outside = this.at(p, side * (stats.width / 2 + WING_THICK + 0.7), v);
    if (turn * side <= 0) this.pullIn(p, stats, c, this.field.total[c], side, v, hold);
    this.shift(c, outside, CELL_CAP, MoveKind.Spill);
  }

  /** The hull shoulders gems to the side. It can ride over any that will not fit. */
  private pushHull(p: Pose, c: number, u: number, v: number): void {
    const near = u >= 0 ? 1 : -1;
    for (const side of [near, -near]) {
      for (let out = 0.7; out <= 3.2 && this.field.total[c] > 0; out += 0.5) {
        this.shift(c, this.at(p, side * (HULL_HALF + out), v), CELL_CAP, MoveKind.Push);
      }
    }
  }

  /** Draws loose gems ahead of the blade's ends one cell inwards, so that they end up in its path. */
  attract(p: Pose, stats: DozerStats): void {
    const { field } = this;
    const { w, h, total, ground, occupied } = field;
    const half = stats.width / 2;
    const near = wingReach(stats) + 0.5;
    const far = near + MAGNET_AHEAD;
    const wide = half + stats.magnet;
    const r = Math.sqrt(wide * wide + far * far);
    const x1 = Math.min(w - 1, Math.floor(p.x + r));
    const z1 = Math.min(h - 1, Math.floor(p.z + r));
    const found: { c: number; to: number; side: number }[] = [];
    for (let z = Math.max(0, Math.floor(p.z - r)); z <= z1; z++) {
      for (let x = Math.max(0, Math.floor(p.x - r)); x <= x1; x++) {
        const c = z * w + x;
        if (total[c] === 0 || total[c] > MAGNET_DEPTH) continue;
        const dx = x + 0.5 - p.x;
        const dz = z + 0.5 - p.z;
        const v = dx * p.hx + dz * p.hz;
        const u = dz * p.hx - dx * p.hz;
        const side = Math.abs(u);
        if (v < near || v > far || side < half - 1 || side > wide) continue;
        const to = this.at(p, u > 0 ? u - 1 : u + 1, v);
        if (to >= 0 && to !== c) found.push({ c, to, side });
      }
    }
    // Nearest first, so that no gem is drawn on twice in one go.
    found.sort((a, b) => a.side - b.side || a.c - b.c);
    for (const { c, to } of found) {
      if (occupied[to] || total[to] >= MAGNET_DEPTH || ground[to] > ground[c]) continue;
      field.move(c, to, Math.min(2, total[c], field.room(to, MAGNET_DEPTH)), MoveKind.Push);
    }
  }

  /** Marks where the dozer now is, so that gems cannot roll into it, and wakes what it has uncovered. */
  occupy(p: Pose, stats: DozerStats, lifted: boolean, wake = true): void {
    const { field } = this;
    this.trace(p, stats, lifted);
    for (const c of this.cells) field.occupied[c] = 2;
    for (const c of this.held) {
      if (field.occupied[c] === 2) continue;
      field.occupied[c] = 0;
      if (wake) field.wake(c);
    }
    for (const c of this.cells) field.occupied[c] = 1;
    const old = this.held;
    this.held = this.cells;
    this.cells = old;
  }

  /** Weight of the gems lying against the blade. In a deep heap, only those no higher than the blade count. */
  load(p: Pose, stats: DozerStats): number {
    const { field } = this;
    const { w, h } = field;
    const half = stats.width / 2;
    const depth = stats.height + stats.plates + 1;
    const cx = p.x + p.hx * (BLADE_REACH + depth / 2);
    const cz = p.z + p.hz * (BLADE_REACH + depth / 2);
    const r = Math.sqrt(half * half + (depth * depth) / 4) + 2;
    let sum = 0;
    const x1 = Math.min(w - 1, Math.floor(cx + r));
    const z1 = Math.min(h - 1, Math.floor(cz + r));
    for (let z = Math.max(0, Math.floor(cz - r)); z <= z1; z++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= x1; x++) {
        const c = z * w + x;
        if (field.total[c] === 0) continue;
        const dx = x + 0.5 - p.x;
        const dz = z + 0.5 - p.z;
        const u = dz * p.hx - dx * p.hz;
        if (Math.abs(u) > half) continue;
        const v = dx * p.hx + dz * p.hz - faceAt(u, stats.width);
        if (v < 0 || v > depth) continue;
        const share = Math.min(1, stats.height / field.total[c]);
        for (let t = 0; t < field.counts.length; t++) sum += share * field.counts[t][c] * field.gems[t].weight;
      }
    }
    return sum;
  }
}
