import { JAR } from './data';
import { type Level, type Point, TALL, WALL } from './types';

/** Too far, or a wall. */
export const NO_WAY = 0x3fffffff;
/** However frightening a place is, it is at most this many times dearer, so there is always a way through. */
const MOST_FEAR = 4;
const SMELL_REACH = 13;
const SMELL_DISCOUNT = 0.3;

/** Danger that hornets shrug off. */
const BRAVE = 1.1;
const WIND_FEAR = 0.8;

/** Neighbours, straight ones first. */
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];

/** Something on a spot that changes what wasps think of the cells round it. */
export interface Influence {
  readonly at: Point;
  readonly is: 'jar' | 'candle' | 'fan';
  /** Which way a fan blows, and how wide. */
  readonly way?: Point;
  readonly spread?: number;
  readonly range: number;
  /** How much dearer a candle makes the cells beside it. */
  readonly strength: number;
}

/** The grid that wasps find their way over. */
export class Room {
  readonly cells: number;

  constructor(readonly level: Level) {
    this.cells = level.w * level.h;
  }

  /** The cell holding a place, or -1 outside the room. */
  cell(x: number, y: number): number {
    const { w, h } = this.level;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    return cx < 0 || cy < 0 || cx >= w || cy >= h ? -1 : cy * w + cx;
  }

  x(cell: number): number {
    return (cell % this.level.w) + 0.5;
  }

  y(cell: number): number {
    return Math.floor(cell / this.level.w) + 0.5;
  }

  open(cell: number): boolean {
    return cell >= 0 && this.level.height[cell] !== WALL;
  }

  /** 0 to 1: how strongly each cell smells of cake or jam. */
  smell(cake: boolean, things: readonly Influence[], out: Float64Array, steam?: Float64Array): void {
    const { level } = this;
    for (let c = 0; c < this.cells; c++) {
      const x = this.x(c);
      const y = this.y(c);
      let s = cake ? Math.max(0, 1 - far(x - level.cake.x, y - level.cake.y) / SMELL_REACH) : 0;
      for (const t of things) {
        if (t.is !== 'jar') continue;
        const jam = JAR.smell * Math.max(0, 1 - far(x - t.at.x, y - t.at.y) / (t.range + 1));
        if (jam > s) s = jam;
      }
      out[c] = level.height[c] === WALL ? 0 : s * (steam ? Math.max(0, 1 - steam[c]) : 1);
    }
  }

  /** What it costs to cross each cell: whole numbers, about 100 for plain floor. */
  costs(danger: Float64Array, smell: Float64Array, things: readonly Influence[], out: Int32Array, bold = false): void {
    const { height } = this.level;
    for (let c = 0; c < this.cells; c++) {
      if (height[c] === WALL) {
        out[c] = NO_WAY;
        continue;
      }
      let fear = bold ? Math.max(0, danger[c] - BRAVE) : danger[c];
      for (const t of bold ? [] : things) {
        if (t.is === 'fan' && t.way && inBeam(t.at, t.way, t.range, t.spread ?? 0, this.x(c), this.y(c)))
          fear += WIND_FEAR;
        if (t.is !== 'candle') continue;
        fear += t.strength * Math.max(0, 1 - far(this.x(c) - t.at.x, this.y(c) - t.at.y) / t.range);
      }
      const base = height[c] === TALL ? 130 : 100;
      out[c] = Math.round(base * (1 + Math.min(MOST_FEAR, fear)) * (1 - SMELL_DISCOUNT * smell[c]));
    }
  }

  /** The cost of moving to a neighbour, or NO_WAY. Never cuts the corner of a wall. */
  step(cost: Int32Array, from: number, d: number): number {
    const { w, h, height } = this.level;
    const cx = (from % w) + DX[d];
    const cy = Math.floor(from / w) + DY[d];
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) return NO_WAY;
    const to = cy * w + cx;
    if (height[to] === WALL) return NO_WAY;
    if (d < 4) return (cost[from] + cost[to]) * 5;
    if (height[from + DX[d]] === WALL || height[from + DY[d] * w] === WALL) return NO_WAY;
    return (cost[from] + cost[to]) * 7;
  }

  /**
   * Whether two cells are the same or touch with no wall at the corner. Flying straight between any two places in such
   * cells never meets a wall, which is why wasps cannot get stuck.
   */
  direct(a: number, b: number): boolean {
    const { w, height } = this.level;
    const dx = (b % w) - (a % w);
    const dy = Math.floor(b / w) - Math.floor(a / w);
    if (dx < -1 || dx > 1 || dy < -1 || dy > 1 || height[b] === WALL) return false;
    return dx === 0 || dy === 0 || (height[a + dx] !== WALL && height[a + dy * w] !== WALL);
  }

  neighbour(from: number, d: number): number {
    return from + DX[d] + DY[d] * this.level.w;
  }

  /** The cheapest way from every cell to any of the goals. */
  flow(cost: Int32Array, goals: readonly number[], out: Int32Array): void {
    out.fill(NO_WAY);
    const heap = new Heap();
    for (const g of goals) {
      out[g] = 0;
      heap.push(0, g);
    }
    while (heap.size > 0) {
      const c = heap.pop();
      const d0 = heap.key;
      if (d0 > out[c]) continue;
      for (let d = 0; d < 8; d++) {
        const s = this.step(cost, c, d);
        if (s === NO_WAY) continue;
        const n = this.neighbour(c, d);
        if (d0 + s < out[n]) {
          out[n] = d0 + s;
          heap.push(d0 + s, n);
        }
      }
    }
  }

  /**
   * A whole path down a flow, starting with `from`. `pick` returns 0 to 1, and chooses between ways that cost nearly
   * the same. Every step is closer to the goal, so it always arrives.
   */
  path(cost: Int32Array, flow: Int32Array, from: number, pick: () => number, slack = SLACK): number[] {
    const path = [from];
    let c = from;
    while (flow[c] > 0 && flow[c] < NO_WAY) {
      let best = NO_WAY;
      for (let d = 0; d < 8; d++) {
        const s = this.step(cost, c, d);
        if (s < NO_WAY) best = Math.min(best, s + flow[this.neighbour(c, d)]);
      }
      const near: number[] = [];
      for (let d = 0; d < 8; d++) {
        const s = this.step(cost, c, d);
        if (s === NO_WAY) continue;
        const n = this.neighbour(c, d);
        if (flow[n] < flow[c] && s + flow[n] <= best + slack) near.push(n);
      }
      if (near.length === 0) break;
      c = near[Math.floor(pick() * near.length)];
      path.push(c);
    }
    return path;
  }

  /** What is left to pay on a path, from its `at`th cell. */
  price(cost: Int32Array, path: readonly number[], at: number): number {
    let sum = 0;
    for (let i = at + 1; i < path.length; i++) {
      const straight = path[i] - path[i - 1];
      const flat = straight === 1 || straight === -1 || straight === this.level.w || straight === -this.level.w;
      sum += (cost[path[i]] + cost[path[i - 1]]) * (flat ? 5 : 7);
    }
    return sum;
  }

  /** Which cells can be hit from a spot: in range, with nothing taller than the spot in the way. */
  view(at: Point, range: number, over = this.level.height[this.cell(at.x, at.y)]): Uint8Array {
    const { height } = this.level;
    const seen = new Uint8Array(this.cells);
    for (let c = 0; c < this.cells; c++) {
      const dx = this.x(c) - at.x;
      const dy = this.y(c) - at.y;
      const d = far(dx, dy);
      if (height[c] === WALL || d > range + 0.5) continue;
      const steps = Math.ceil(d * 5);
      let clear = true;
      for (let i = 1; i < steps && clear; i++) {
        const on = this.cell(at.x + (dx * i) / steps, at.y + (dy * i) / steps);
        clear = on === c || height[on] <= over;
      }
      if (clear) seen[c] = 1;
    }
    return seen;
  }
}

/** How much dearer a step may be and still be picked. About a third of a cell. */
const SLACK = 300;

export const far = (dx: number, dy: number): number => Math.sqrt(dx * dx + dy * dy);

/** Whether a place is inside a beam: a corridor that widens as it goes. */
export function inBeam(at: Point, way: Point, range: number, spread: number, x: number, y: number): boolean {
  const dx = x - at.x;
  const dy = y - at.y;
  const along = dx * way.x + dy * way.y;
  const across = dx * way.y - dy * way.x;
  return along > 0 && along <= range && Math.abs(across) <= BEAM + along * spread;
}
const BEAM = 0.75;

/** A binary heap of cells. Equal keys come out lowest cell first, so the order never depends on history. */
class Heap {
  private readonly keys: number[] = [];
  private readonly cells: number[] = [];
  /** The key of the last cell popped. */
  key = 0;

  get size(): number {
    return this.keys.length;
  }

  private before(a: number, b: number): boolean {
    return this.keys[a] < this.keys[b] || (this.keys[a] === this.keys[b] && this.cells[a] < this.cells[b]);
  }

  private swap(a: number, b: number): void {
    const { keys, cells } = this;
    [keys[a], keys[b]] = [keys[b], keys[a]];
    [cells[a], cells[b]] = [cells[b], cells[a]];
  }

  push(key: number, cell: number): void {
    let i = this.keys.push(key) - 1;
    this.cells.push(cell);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (!this.before(i, up)) break;
      this.swap(i, up);
      i = up;
    }
  }

  pop(): number {
    this.key = this.keys[0];
    const cell = this.cells[0];
    this.swap(0, this.keys.length - 1);
    this.keys.pop();
    this.cells.pop();
    for (let i = 0; ; ) {
      let least = i;
      for (const kid of [2 * i + 1, 2 * i + 2]) if (kid < this.keys.length && this.before(kid, least)) least = kid;
      if (least === i) return cell;
      this.swap(i, least);
      i = least;
    }
  }
}
