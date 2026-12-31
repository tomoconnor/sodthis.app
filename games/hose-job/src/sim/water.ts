import { FULL } from './constants';
import type { Rect } from './types';

/** Most water that crosses from one cell to the next, sideways or upwards, per tick. */
const FLOW = FULL / 2;
/** Most landed water the fire uses per cell per tick. Slow enough for a pool to build up. */
const SOAK = FULL / 16;

/**
 * Water as whole units in a grid of cells. Every move either lowers water or
 * evens out one row, so the total never changes and movement always dies out.
 * Once nothing moves, `step` does nothing until `wake`.
 */
export class Water {
  readonly vol: Uint16Array;
  readonly solid: Uint8Array;
  /** Cells that passed water down on the last tick: falling, so not spreading or under pressure. */
  readonly falling: Uint8Array;
  drained = 0;
  used = 0;
  active = false;

  private readonly pressed: Uint8Array;
  private readonly queue: Int32Array;
  /** One row's sideways changes, so that every cell in it moves at once. */
  private readonly change: Int16Array;
  /** Top cell of each column in the body being levelled. */
  private readonly tops: Int32Array;

  constructor(
    readonly w: number,
    readonly h: number,
    private readonly fire: Rect,
    private readonly need: number,
  ) {
    const n = w * h;
    this.vol = new Uint16Array(n);
    this.solid = new Uint8Array(n);
    this.falling = new Uint8Array(n);
    this.pressed = new Uint8Array(n);
    this.queue = new Int32Array(n);
    this.change = new Int16Array(w);
    this.tops = new Int32Array(n);
  }

  /** Water still on the board. */
  onBoard(): number {
    let sum = 0;
    for (let i = 0; i < this.vol.length; i++) sum += this.vol[i];
    return sum;
  }

  wake(): void {
    this.active = true;
  }

  step(): void {
    if (!this.active) return;
    const fell = this.fall();
    const fanned = this.fan();
    const spread = this.spread();
    const levelled = this.level();
    const burnt = this.feedFire();
    this.active = fell || fanned || spread || levelled || burnt;
  }

  private fall(): boolean {
    const { w, h, vol, solid, falling } = this;
    let moved = false;
    falling.fill(0);
    for (let i = w * (h - 1); i < w * h; i++) {
      if (vol[i] === 0) continue;
      this.drained += vol[i];
      vol[i] = 0;
      moved = true;
    }
    for (let i = w * (h - 1) - 1; i >= 0; i--) {
      if (vol[i] === 0 || solid[i + w]) continue;
      const m = Math.min(vol[i], FULL - vol[i + w]);
      if (m === 0) continue;
      vol[i] -= m;
      vol[i + w] += m;
      falling[i] = 1;
      moved = true;
    }
    return moved;
  }

  /** Falling water widens into the air beside it, so a stream is not stuck at one cell across. */
  private fan(): boolean {
    const { w, h, vol, solid, falling, change } = this;
    let moved = false;
    for (let y = 0; y < h - 1; y++) {
      const row = y * w;
      let any = false;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        if (!falling[i] || vol[i] < 4) continue;
        for (const side of [-1, 1]) {
          const j = i + side;
          if (x + side < 0 || x + side >= w || solid[j] || solid[j + w] || vol[j + w] === FULL) continue;
          const m = (vol[i] - vol[j]) >> 2;
          if (m <= 0) continue;
          change[x] -= m;
          change[x + side] += m;
          any = true;
        }
      }
      if (!any) continue;
      moved = true;
      for (let x = 0; x < w; x++) vol[row + x] += change[x];
      change.fill(0);
    }
    return moved;
  }

  /**
   * Sideways flow. In each row, a run of cells that rest on something either pours
   * towards an edge it can fall from, or evens itself out.
   */
  private spread(): boolean {
    const { w, h, vol, solid, falling } = this;
    let moved = false;
    for (let y = 0; y < h - 1; y++) {
      const end = (y + 1) * w;
      for (let i = y * w; i < end; i++) {
        let total = 0;
        const from = i;
        while (i < end && !solid[i] && !falling[i] && (solid[i + w] || vol[i + w] === FULL)) total += vol[i++];
        if (total === 0) continue;
        const to = i - 1;
        // The run stopped at a wall, or at a cell water can fall from.
        const left = from > y * w && !solid[from - 1] && vol[from - 1] < FULL;
        const right = i < end && !solid[i] && vol[i] < FULL;
        if (left || right ? this.pourOut(from, to, left, right) : this.flatten(from, to, total)) moved = true;
      }
    }
    return moved;
  }

  private shift(from: number, to: number, want: number): boolean {
    const { vol } = this;
    const m = Math.min(want, FLOW, vol[from], FULL - vol[to]);
    vol[from] -= m;
    vol[to] += m;
    return m > 0;
  }

  /** Cells nearest the edge go first, so water moves at most one cell per tick. */
  private pourOut(from: number, to: number, left: boolean, right: boolean): boolean {
    const middle = left && right ? (from + to) / 2 : left ? to + 1 : from - 1;
    let moved = false;
    for (let i = from; i < middle; i++) if (this.shift(i, i - 1, FLOW)) moved = true;
    for (let i = to; i > middle; i--) if (this.shift(i, i + 1, FLOW)) moved = true;
    if (left && right && Number.isInteger(middle)) {
      const half = this.vol[middle] >> 1;
      if (this.shift(middle, middle - 1, half)) moved = true;
      if (this.shift(middle, middle + 1, half + 1)) moved = true;
    }
    return moved;
  }

  /** Moves the excess on each side of every boundary across it. Stops with all cells within one unit. */
  private flatten(from: number, to: number, total: number): boolean {
    const { vol } = this;
    const length = to - from + 1;
    const share = (k: number) => Math.floor((total * k) / length);
    let moved = false;
    let after = 0;
    for (let i = to; i > from; i--) {
      after += vol[i];
      const excess = total - after - share(i - from);
      if (excess > 0) {
        const before = vol[i];
        if (this.shift(i - 1, i, excess)) moved = true;
        after += vol[i] - before;
      }
    }
    let before = 0;
    for (let i = from; i < to; i++) {
      before += vol[i];
      const lack = share(i + 1 - from) - before;
      if (lack > 0) {
        const was = vol[i];
        if (this.shift(i + 1, i, lack)) moved = true;
        before += vol[i] - was;
      }
    }
    return moved;
  }

  /** Pressure: within each connected body, moves water from its highest surface to its lowest. */
  private level(): boolean {
    const { w, h, vol, solid, falling, pressed, queue, tops } = this;
    let any = false;
    for (let i = w * h - 1; i >= 0; i--) {
      const held = i + w < w * h && (solid[i + w] === 1 || pressed[i + w] === 1);
      pressed[i] = vol[i] === FULL && !falling[i] && held ? 1 : 0;
      if (pressed[i]) any = true;
    }
    if (!any) return false;

    let moved = false;
    for (let start = 0; start < w * h; start++) {
      if (pressed[start] !== 1) continue;
      let count = 1;
      let topCount = 0;
      let high = Infinity;
      let low = -1;
      queue[0] = start;
      pressed[start] = 2;
      for (let k = 0; k < count; k++) {
        const i = queue[k];
        const x = i % w;
        if (x > 0 && pressed[i - 1] === 1) pressed[(queue[count++] = i - 1)] = 2;
        if (x < w - 1 && pressed[i + 1] === 1) pressed[(queue[count++] = i + 1)] = 2;
        if (i + w < w * h && pressed[i + w] === 1) pressed[(queue[count++] = i + w)] = 2;
        const up = i - w;
        if (up < 0 || solid[up]) continue;
        if (pressed[up]) {
          if (pressed[up] === 1) pressed[(queue[count++] = up)] = 2;
          continue;
        }
        // Water falling onto this column is not part of it yet.
        if (falling[up] || vol[up] === FULL) continue;
        tops[topCount++] = i;
        const row = Math.floor(up / w);
        high = Math.min(high, vol[up] > 0 ? row : row + 1);
        low = Math.max(low, row);
      }
      if (high < low && this.transfer(topCount, high, low)) moved = true;
    }
    return moved;
  }

  private transfer(topCount: number, high: number, low: number): boolean {
    const { w, vol, tops } = this;
    let moved = false;
    let d = 0;
    for (let k = 0; k < topCount; k++) {
      const to = tops[k] - w;
      if (Math.floor(to / w) !== low) continue;
      let want = Math.min(FLOW, FULL - vol[to]);
      while (want > 0 && d < topCount) {
        const surface = tops[d] - w;
        const from = vol[surface] > 0 ? surface : tops[d];
        const m = Math.floor(from / w) === high ? Math.min(want, vol[from]) : 0;
        if (m === 0) {
          d++;
          continue;
        }
        vol[from] -= m;
        vol[to] += m;
        want -= m;
        moved = true;
        // The next cell down is a row lower: leave it for the next tick.
        if (vol[from] === 0) d++;
      }
    }
    return moved;
  }

  /**
   * Water counts once it has landed, so it is seen pouring over whatever is burning
   * and pooling round it. Nothing gets out through the bottom of the fire unused.
   */
  private feedFire(): boolean {
    const { w, h, vol, solid, falling, fire } = this;
    let burnt = false;
    for (let y = fire.y; y < fire.y + fire.h; y++) {
      const last = y === fire.y + fire.h - 1;
      for (let i = y * w + fire.x; i < y * w + fire.x + fire.w; i++) {
        const leaving = last && (y === h - 1 || !solid[i + w]);
        const landed = !falling[i] && (solid[i + w] || vol[i + w] === FULL);
        if (!landed && !leaving) continue;
        const m = Math.min(vol[i], leaving ? FULL : SOAK, this.need - this.used);
        if (m === 0) continue;
        vol[i] -= m;
        this.used += m;
        burnt = true;
      }
    }
    return burnt;
  }
}
