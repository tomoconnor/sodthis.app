import type { Crowd } from './crowd';
import type { Terrain } from './terrain';

/** Uniform grid over one crowd, rebuilt by counting sort. */
export class SpatialGrid {
  /** Agents in cell c are items[start[c]] up to items[start[c + 1]]. */
  readonly start: Int32Array;
  readonly items: Int32Array;
  readonly cellOf: Int32Array;
  private readonly cursor: Int32Array;

  constructor(
    private readonly terrain: Terrain,
    cap: number,
  ) {
    const n = terrain.cols * terrain.rows;
    this.start = new Int32Array(n + 1);
    this.cursor = new Int32Array(n);
    this.items = new Int32Array(cap);
    this.cellOf = new Int32Array(cap);
  }

  build(crowd: Crowd): void {
    const { start, cursor, items, cellOf, terrain } = this;
    start.fill(0);
    for (let i = 0; i < crowd.count; i++) {
      const c = terrain.cellAt(crowd.x[i], crowd.y[i]);
      cellOf[i] = c;
      start[c + 1]++;
    }
    for (let c = 0; c < cursor.length; c++) {
      cursor[c] = start[c];
      start[c + 1] += start[c];
    }
    for (let i = 0; i < crowd.count; i++) items[cursor[cellOf[i]]++] = i;
  }

  countIn(cell: number): number {
    return this.start[cell + 1] - this.start[cell];
  }
}
