import type { Room } from './room';
import type { Point } from './types';

export const STEAM_TICKS = 6;
const KEEPS = 0.965;
const SPREADS = 0.07;
const GONE = 0.01;

/** Steam in the air, cell by cell: 1 is thick enough to hide anything. It spreads, thins and goes where the wind goes. */
export class Steam {
  readonly thick: Float64Array;
  private spare: Float64Array;
  /** Whether there is any at all. */
  any = false;

  constructor(private readonly room: Room) {
    this.thick = new Float64Array(room.cells);
    this.spare = new Float64Array(room.cells);
  }

  add(at: Point, amount: number): void {
    const c = this.room.cell(at.x, at.y);
    this.thick[c] = Math.min(3, this.thick[c] + amount);
    this.any = true;
  }

  clear(): void {
    this.thick.fill(0);
    this.any = false;
  }

  /** Wind moves part of what is in a cell to the next one along. */
  blow(from: number, dx: number, dy: number, share: number): void {
    const { room, thick } = this;
    if (thick[from] < GONE) return;
    const to = room.cell(room.x(from) + dx * 1.2, room.y(from) + dy * 1.2);
    if (to === from || !room.open(to)) return;
    const moved = thick[from] * share;
    thick[from] -= moved;
    thick[to] += moved;
  }

  spread(): void {
    const { room, thick, spare } = this;
    const { w } = room.level;
    this.any = false;
    spare.fill(0);
    for (let c = 0; c < thick.length; c++) {
      const s = thick[c] * KEEPS;
      if (s < GONE) continue;
      this.any = true;
      let left = s;
      // The outside of every room is wall, so the neighbours always exist.
      for (const n of [c - 1, c + 1, c - w, c + w]) {
        if (!room.open(n)) continue;
        spare[n] += s * SPREADS;
        left -= s * SPREADS;
      }
      spare[c] += left;
    }
    thick.set(spare);
  }
}
