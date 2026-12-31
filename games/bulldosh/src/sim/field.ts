import { CELL_CAP, PIT_DEPTH, TOPPLE_MAX } from './constants';
import type { Rng } from './rng';
import type { GemType } from './types';

export const enum MoveKind {
  Topple,
  Push,
  Spill,
}

/**
 * What moved in the last tick, for the renderer only. The sim never reads it back.
 * Holds groups of [from, to, gem type, kind]; entries past the limit are dropped.
 */
export class MoveLog {
  static readonly STRIDE = 4;
  readonly data = new Int32Array(4 * 16384);
  count = 0;

  add(from: number, to: number, type: number, kind: MoveKind): void {
    const i = this.count * 4;
    if (i >= this.data.length) return;
    this.data[i] = from;
    this.data[i + 1] = to;
    this.data[i + 2] = type;
    this.data[i + 3] = kind;
    this.count++;
  }
}

/** All the gems, as whole numbers per type in each cell. The outer ring of cells must be solid. */
export class Field {
  readonly counts: Uint16Array[];
  readonly total: Uint16Array;
  readonly pit: Uint8Array;
  /** Cells the dozer is standing in or holding with its blade. Gems cannot roll into them. */
  readonly occupied: Uint8Array;
  readonly sold: number[];
  money = 0;
  readonly log = new MoveLog();

  /** Cells to look at in the next round of collapse, in order. */
  private active: Int32Array;
  private spare: Int32Array;
  activeCount = 0;
  private readonly queued: Uint8Array;
  private readonly around: number[];

  /** While set, moves are recorded here so that they can be undone. */
  private undo: number[] | null = null;

  constructor(
    readonly w: number,
    readonly h: number,
    readonly gems: readonly GemType[],
    public solid: Uint8Array,
    public ground: Uint8Array,
    private readonly rng: Rng,
  ) {
    const n = w * h;
    this.counts = gems.map(() => new Uint16Array(n));
    this.total = new Uint16Array(n);
    this.pit = new Uint8Array(n);
    this.occupied = new Uint8Array(n);
    this.sold = gems.map(() => 0);
    this.active = new Int32Array(n);
    this.spare = new Int32Array(n);
    this.queued = new Uint8Array(n);
    // Clockwise, so even entries are straight and odd ones diagonal.
    this.around = [1, 1 + w, w, w - 1, -1, -1 - w, -w, 1 - w];
  }

  put(c: number, type: number, n: number): void {
    this.counts[type][c] += n;
    this.total[c] += n;
    this.wake(c);
  }

  private wakeOne(c: number): void {
    if (this.queued[c] || this.total[c] === 0) return;
    this.queued[c] = 1;
    this.active[this.activeCount++] = c;
  }

  /** Has this cell and its neighbours looked at in the next round. */
  wake(c: number): void {
    this.wakeOne(c);
    for (let i = 0; i < 8; i++) {
      const n = c + this.around[i];
      if (n >= 0 && n < this.total.length) this.wakeOne(n);
    }
  }

  wakeAll(): void {
    for (let c = 0; c < this.total.length; c++) this.wakeOne(c);
  }

  /** How many more gems a cell will take, stacked no higher than `limit`. */
  room(c: number, limit: number): number {
    if (this.solid[c]) return 0;
    if (this.pit[c]) return 0xffff;
    return Math.max(0, limit - this.total[c]);
  }

  /** Moves `n` gems. A gem that lands in the pit is sold. */
  move(from: number, to: number, n: number, kind: MoveKind): void {
    for (let i = 0; i < n; i++) {
      const type = this.pick(from);
      this.counts[type][from]--;
      this.total[from]--;
      if (this.pit[to]) {
        this.sold[type]++;
        this.money += this.gems[type].value;
      } else {
        this.counts[type][to]++;
        this.total[to]++;
      }
      this.undo?.push(from, to, type);
      this.log.add(from, to, type, kind);
    }
    if (n > 0) {
      this.wake(from);
      this.wake(to);
    }
  }

  /** Uncovers a pit. Anything lying on the cover drops in and is sold. */
  openPit(c: number): void {
    this.pit[c] = 1;
    this.counts.forEach((a, t) => {
      this.sold[t] += a[c];
      this.money += a[c] * this.gems[t].value;
      a[c] = 0;
    });
    this.total[c] = 0;
  }

  /** Which type goes first is random, weighted by what is in the cell, so mixed heaps stay mixed. */
  private pick(c: number): number {
    const last = this.counts.length - 1;
    if (last === 0) return 0;
    const total = this.total[c];
    for (let t = 0; t <= last; t++) if (this.counts[t][c] === total) return t;
    let r = this.rng.below(total);
    for (let t = 0; t < last; t++) {
      r -= this.counts[t][c];
      if (r < 0) return t;
    }
    return last;
  }

  /** Runs `attempt`; if it returns false, puts every gem and coin back as it was. */
  tryMoves(attempt: () => boolean): boolean {
    const moves: number[] = [];
    const rng = this.rng.state;
    const logged = this.log.count;
    this.undo = moves;
    const ok = attempt();
    this.undo = null;
    if (ok) return true;
    for (let i = moves.length - 3; i >= 0; i -= 3) {
      const from = moves[i];
      const to = moves[i + 1];
      const type = moves[i + 2];
      if (this.pit[to]) {
        this.sold[type]--;
        this.money -= this.gems[type].value;
      } else {
        this.counts[type][to]--;
        this.total[to]--;
      }
      this.counts[type][from]++;
      this.total[from]++;
      this.wake(from);
    }
    this.rng.state = rng;
    this.log.count = logged;
    return false;
  }

  /** One round of collapse. `tick` alternates the direction and the order neighbours are tried in. */
  collapse(tick: number): void {
    const list = this.active;
    const n = this.activeCount;
    this.active = this.spare;
    this.spare = list;
    this.activeCount = 0;
    for (let i = 0; i < n; i++) this.queued[list[i]] = 0;
    if (tick & 1) for (let i = n - 1; i >= 0; i--) this.relax(list[i], tick);
    else for (let i = 0; i < n; i++) this.relax(list[i], tick);
  }

  /** Lets gems roll from a cell to its steepest neighbour. */
  private relax(c: number, tick: number): void {
    const n = this.total[c];
    if (n === 0) return;
    const { solid, occupied, total, ground, pit, around } = this;
    const top = ground[c] + n;
    const first = (Math.imul(c, 0x9e3779b1) + Math.imul(tick, 0x6d2b79f5)) >>> 29;
    let best = -1;
    let bestDrop = 0;
    let steepest = 0;
    for (let k = 0; k < 8; k++) {
      const i = (first + k) & 7;
      const to = c + around[i];
      if (solid[to] || occupied[to] || total[to] >= CELL_CAP) continue;
      const drop = top - (pit[to] ? -PIT_DEPTH : ground[to] + total[to]);
      const diagonal = i & 1;
      if (drop < 2 + diagonal) continue;
      if (diagonal) {
        // Do not squeeze between two blocked cells, or round the end of the blade.
        const a = c + around[(i + 7) & 7];
        const b = c + around[(i + 1) & 7];
        if (solid[a] || occupied[a] || solid[b] || occupied[b]) continue;
      }
      const steepness = diagonal ? drop * 0.7 : drop;
      if (steepness <= steepest) continue;
      steepest = steepness;
      best = to;
      bestDrop = drop;
    }
    if (best >= 0) this.move(c, best, Math.min(n, TOPPLE_MAX, bestDrop >> 1), MoveKind.Topple);
  }

  /** Total of each type still on the ground. */
  remaining(): number[] {
    return this.counts.map((a) => a.reduce((s, v) => s + v, 0));
  }

  activeCells(): number[] {
    return Array.from(this.active.subarray(0, this.activeCount));
  }

  setActive(cells: readonly number[]): void {
    this.queued.fill(0);
    this.activeCount = 0;
    for (const c of cells) {
      this.queued[c] = 1;
      this.active[this.activeCount++] = c;
    }
  }
}
