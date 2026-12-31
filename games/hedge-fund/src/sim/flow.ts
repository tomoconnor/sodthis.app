import { CELL } from './constants';
import { HEDGE, OPEN, RAIL, type Terrain } from './terrain';

const DX = [0, 0, -1, 1, -1, 1, -1, 1];
const DY = [1, -1, 0, 0, 1, 1, -1, -1];
const DIAGONAL = Math.sqrt(2);
const UNIT = Math.sqrt(0.5);
/** Dwarfs any route through hedges, yet leaves doubles enough precision to rank them. */
const OFF_LANE = 1e12;

export interface FlowCosts {
  /** Extra cost of a hedge cell per point of its remaining health. */
  hedge: number;
  /** Below this row soldiers only step sideways if a railing is dead ahead: they keep to the lane they were aimed at. */
  strictBelowRow: number;
  /** Multiplier for steps down the field. */
  down: number;
}

/**
 * Dijkstra from the goal cells outwards. Each cell stores the direction of the
 * first step on its cheapest route. Intact hedges are passable at a price;
 * railings are not passable.
 */
export class FlowField {
  readonly dist: Float64Array;
  readonly dirX: Float64Array;
  readonly dirY: Float64Array;
  private readonly heapCell: Int32Array;
  private readonly heapKey: Float64Array;
  private heapSize = 0;

  constructor(private readonly terrain: Terrain) {
    const n = terrain.cols * terrain.rows;
    this.dist = new Float64Array(n);
    this.dirX = new Float64Array(n);
    this.dirY = new Float64Array(n);
    this.heapCell = new Int32Array(n * 9 + 1);
    this.heapKey = new Float64Array(n * 9 + 1);
  }

  begin(): void {
    this.dist.fill(Infinity);
    this.dirX.fill(0);
    this.dirY.fill(0);
    this.heapSize = 0;
  }

  addGoal(cell: number): void {
    if (this.terrain.kind[cell] === RAIL || this.dist[cell] === 0) return;
    this.dist[cell] = 0;
    this.push(cell, 0);
  }

  solve(costs: FlowCosts): void {
    const { cols, rows, kind, hp } = this.terrain;
    const { dist, dirX, dirY } = this;
    while (this.heapSize > 0) {
      const key = this.heapKey[0];
      const c = this.pop();
      if (key > dist[c]) continue;
      const cx = c % cols;
      const cy = (c - cx) / cols;
      const hedge = kind[c] === HEDGE;
      const enter = hedge ? 1 + hp[c] * costs.hedge : 1;
      // Relax each neighbour n that would step in direction k to arrive at c.
      for (let k = 0; k < 8; k++) {
        const nx = cx - DX[k];
        const ny = cy - DY[k];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const n = ny * cols + nx;
        if (kind[n] === RAIL) continue;
        let step = enter;
        if (k >= 4) {
          // No cutting corners, and hedges are only hacked face on.
          if (hedge || kind[ny * cols + cx] !== OPEN || kind[cy * cols + nx] !== OPEN) continue;
          step *= DIAGONAL;
        }
        if (DX[k] !== 0 && ny < costs.strictBelowRow) step += OFF_LANE;
        if (DY[k] < 0) step *= costs.down;
        const d = key + step;
        if (d < dist[n]) {
          dist[n] = d;
          const len = k >= 4 ? UNIT : 1;
          dirX[n] = DX[k] * len;
          dirY[n] = DY[k] * len;
          this.push(n, d);
        }
      }
    }
  }

  private push(cell: number, key: number): void {
    const { heapCell, heapKey } = this;
    let i = this.heapSize++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapKey[p] <= key) break;
      heapKey[i] = heapKey[p];
      heapCell[i] = heapCell[p];
      i = p;
    }
    heapKey[i] = key;
    heapCell[i] = cell;
  }

  private pop(): number {
    const { heapCell, heapKey } = this;
    const top = heapCell[0];
    const n = --this.heapSize;
    const key = heapKey[n];
    const cell = heapCell[n];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && heapKey[c + 1] < heapKey[c]) c++;
      if (heapKey[c] >= key) break;
      heapKey[i] = heapKey[c];
      heapCell[i] = heapCell[c];
      i = c;
    }
    heapKey[i] = key;
    heapCell[i] = cell;
    return top;
  }
}

/** Cost per health point so that a hedge cell costs the time taken to cut it, in cells walked. */
export function hedgeCost(speed: number, hackPerSecond: number): number {
  return speed / (CELL * hackPerSecond);
}
