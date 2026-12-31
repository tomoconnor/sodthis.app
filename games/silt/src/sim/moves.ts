import { UNITS_PER_CELL as U } from './constants';
import type { Sim } from './sim';

/** A whole drag: block index and the cell it ends in. */
export interface Move {
  readonly block: number;
  readonly x: number;
  readonly y: number;
}

/**
 * Cell-by-cell path to every position the block can reach, as a map from
 * `y * cols + x` to the previous position (the start maps to itself).
 */
function explore(sim: Sim, block: number): Map<number, number> {
  const { cols } = sim.level;
  const { w, h } = sim.level.blocks[block];
  const start = sim.blockY[block] * cols + sim.blockX[block];
  const cameFrom = new Map([[start, start]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const x = queue[i] % cols;
    const y = Math.floor(queue[i] / cols);
    for (const [nx, ny] of [
      [x, y - 1],
      [x - 1, y],
      [x + 1, y],
      [x, y + 1],
    ]) {
      const key = ny * cols + nx;
      if (cameFrom.has(key) || !sim.isFree(nx, ny, w, h, block)) continue;
      cameFrom.set(key, queue[i]);
      queue.push(key);
    }
  }
  return cameFrom;
}

/** Every other cell position the block can be dragged to, nearest first. */
export function reachable(sim: Sim, block: number): Move[] {
  if (!sim.alive[block]) return [];
  const { cols } = sim.level;
  return [...explore(sim, block).keys()].slice(1).map((key) => ({ block, x: key % cols, y: Math.floor(key / cols) }));
}

/** Performs a move through the same grab, drag and release calls a player makes. */
export function applyMove(sim: Sim, move: Move): boolean {
  if (!sim.alive[move.block] || sim.held !== -1) return false;
  const { cols } = sim.level;
  const cameFrom = explore(sim, move.block);
  let key = move.y * cols + move.x;
  const path: number[] = [];
  while (cameFrom.get(key) !== key) {
    const previous = cameFrom.get(key);
    if (previous === undefined) return false;
    path.push(key);
    key = previous;
  }
  sim.grab(move.block);
  for (const step of path.reverse()) sim.dragTo((step % cols) * U, Math.floor(step / cols) * U);
  return sim.release();
}
