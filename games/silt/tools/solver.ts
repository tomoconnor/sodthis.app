import { applyMove, reachable, Sim, type LevelDef, type Move, type Snapshot } from '../src/sim';

export interface SolveOptions {
  /** Play with the sweep rule on. */
  sweep?: boolean;
  maxNodes?: number;
  maxMs?: number;
  /** Cost per move already made. Higher looks for shorter solutions, more slowly. */
  moveCost?: number;
}

export type SolveResult = { nodes: number; ms: number } & (
  | { status: 'solved'; moves: Move[] }
  /** Every distinct settled position was tried and none wins. */
  | { status: 'exhausted' }
  /** Gave up. This says nothing about whether the level can be won. */
  | { status: 'limit'; reason: 'nodes' | 'time' | 'unsettled' }
);

interface Node {
  state: Snapshot;
  sandHash: string;
  parent: Node | null;
  move: Move | null;
  depth: number;
}

/** Two independent 32-bit hashes, so an accidental clash is vanishingly unlikely. */
function hashSand(sand: readonly Uint8Array[]): string {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (const tray of sand) {
    for (let i = 0; i < tray.length; i++) {
      a = Math.imul(a ^ tray[i], 0x01000193);
      b = Math.imul(b + tray[i] + 1, 0x85ebca6b);
      b ^= b >>> 13;
    }
  }
  return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

function movesTo(node: Node): Move[] {
  const moves: Move[] = [];
  for (let n: Node | null = node; n?.move; n = n.parent) moves.push(n.move);
  return moves.reverse();
}

/**
 * Best-first search over whole moves, each followed by running until settled.
 * Nothing is pruned except repeats, so an empty queue really means exhausted.
 *
 * Repeats are judged on block positions, fills and sand. The PRNG state is left
 * out, so two routes to one picture count as the same even though later sand
 * might fall slightly differently.
 */
export function solve(level: LevelDef, options: SolveOptions = {}): SolveResult {
  const { sweep = false, maxNodes = 400_000, maxMs = 30_000, moveCost = 1 } = options;
  const started = performance.now();
  const sim = new Sim(level);
  sim.sweeping = sweep;
  const total = level.blocks.reduce((n, b) => n + b.capacity, 0);
  let nodes = 0;
  let unsettled = !sim.settle();
  const stats = (): { nodes: number; ms: number } => ({ nodes, ms: Math.round(performance.now() - started) });

  // Interchangeable blocks swapping places is not a new position.
  const kind = level.blocks.map((b) => `${b.color},${b.w},${b.h},${b.capacity}`);
  const key = (sandHash: string): string => {
    const blocks: string[] = [];
    for (let b = 0; b < kind.length; b++) {
      if (sim.alive[b]) blocks.push(`${kind[b]},${sim.fill[b]},${sim.blockX[b]},${sim.blockY[b]}`);
    }
    return `${sandHash}|${blocks.sort().join('|')}`;
  };
  const priority = (depth: number): number => {
    let left = total;
    let alive = 0;
    for (let b = 0; b < kind.length; b++) {
      left -= sim.fill[b];
      alive += sim.alive[b];
    }
    return Math.round((left / total) * 60 + alive * 4 + depth * moveCost);
  };

  const root: Node = {
    state: sim.snapshot(),
    sandHash: hashSand(sim.sand),
    parent: null,
    move: null,
    depth: 0,
  };
  if (sim.isWon()) return { status: 'solved', moves: [], ...stats() };
  const seen = new Set([key(root.sandHash)]);
  // One first-in, first-out queue per priority.
  const queues: { items: Node[]; next: number }[] = [];
  const push = (node: Node, p: number): void => {
    while (queues.length <= p) queues.push({ items: [], next: 0 });
    queues[p].items.push(node);
  };
  push(root, priority(0));

  for (;;) {
    const queue = queues.find((q) => q.next < q.items.length);
    if (!queue) {
      return unsettled ? { status: 'limit', reason: 'unsettled', ...stats() } : { status: 'exhausted', ...stats() };
    }
    const node = queue.items[queue.next];
    queue.items[queue.next++] = undefined as unknown as Node;
    for (let b = 0; b < kind.length; b++) {
      if (!node.state.alive[b]) continue;
      sim.restore(node.state);
      for (const move of reachable(sim, b)) {
        if (nodes >= maxNodes) return { status: 'limit', reason: 'nodes', ...stats() };
        if (performance.now() - started > maxMs) return { status: 'limit', reason: 'time', ...stats() };
        nodes++;
        sim.restore(node.state);
        applyMove(sim, move);
        if (!sim.settle()) {
          unsettled = true;
          continue;
        }
        const sandHash = sim.tick === node.state.tick ? node.sandHash : hashSand(sim.sand);
        const id = key(sandHash);
        if (seen.has(id)) continue;
        seen.add(id);
        const child: Node = { state: sim.snapshot(node.state), sandHash, parent: node, move, depth: node.depth + 1 };
        if (sim.isWon()) return { status: 'solved', moves: movesTo(child), ...stats() };
        push(child, priority(child.depth));
      }
    }
  }
}

export interface Replay {
  won: boolean;
  /** Grains still in trays after each move. */
  left: number[];
}

/** Plays a move list, settling after each. Stops at the first illegal move or win. */
export function replay(level: LevelDef, moves: readonly Move[], sweep = false): Replay {
  const sim = new Sim(level);
  sim.sweeping = sweep;
  const left: number[] = [];
  sim.settle();
  for (const move of moves) {
    if (sim.isWon() || !applyMove(sim, move) || !sim.settle()) return { won: false, left };
    left.push(sim.sand.reduce((n, tray) => n + tray.reduce((m, g) => m + (g ? 1 : 0), 0), 0));
  }
  return { won: sim.isWon(), left };
}

/** Drops any move a winning list turns out not to need. */
export function shorten(level: LevelDef, moves: readonly Move[], sweep = false): Move[] {
  let best = [...moves];
  for (let i = 0; i < best.length; ) {
    const without = best.filter((_, n) => n !== i);
    if (replay(level, without, sweep).won) {
      best = without;
      i = 0;
    } else {
      i++;
    }
  }
  return best;
}
