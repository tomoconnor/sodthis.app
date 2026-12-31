import { MAX_TALL, WIDE } from './data';

/**
 * The lines between tiles, where hedges grow. Each has a number: two for every corner of the grid, the first
 * for the line running right from it and the second for the line running down.
 */
const ACROSS = WIDE + 1;
export const EDGES = 2 * ACROSS * (MAX_TALL + 1);

export interface Edge {
  /** The corner it starts from. */
  readonly x: number;
  readonly y: number;
  readonly down: boolean;
}
export const edge = (x: number, y: number, down: boolean): number => 2 * (y * ACROSS + x) + (down ? 1 : 0);
export function edgeAt(id: number): Edge {
  const corner = Math.floor(id / 2);
  const x = corner % ACROSS;
  return { x, y: (corner - x) / ACROSS, down: id % 2 === 1 };
}
/** The tiles on either side, leaving out any that are off the farm. */
export function besideEdge(id: number, tall: number): number[] {
  const { x, y, down } = edgeAt(id);
  const out: number[] = [];
  const add = (tx: number, ty: number): void => {
    if (tx >= 0 && tx < WIDE && ty >= 0 && ty < tall) out.push(ty * WIDE + tx);
  };
  if (down) add(x - 1, y);
  else add(x, y - 1);
  add(x, y);
  return out;
}
/** Every line round the box with these two tiles at opposite corners. */
export function edgesRound(a: number, b: number): number[] {
  const [ax, ay, bx, by] = [a % WIDE, Math.floor(a / WIDE), b % WIDE, Math.floor(b / WIDE)];
  const [x0, x1] = [Math.min(ax, bx), Math.max(ax, bx) + 1];
  const [y0, y1] = [Math.min(ay, by), Math.max(ay, by) + 1];
  const out: number[] = [];
  for (let x = x0; x < x1; x++) out.push(edge(x, y0, false), edge(x, y1, false));
  for (let y = y0; y < y1; y++) out.push(edge(x0, y, true), edge(x1, y, true));
  return out;
}
