import { applyMove, GRAINS_PER_CELL as G, reachable, Sim, type LevelDef, type Move } from '../src/sim';

export interface Difficulty {
  moves: number;
  /** Longest run of moves in the solution during which nothing pours: how far ahead you must plan. */
  quiet: number;
  /** Moves in the solution made while some other pour was there for the taking. */
  restraint: number;
  /** Share of games won by a casual player, who takes any pour going and otherwise shuffles about. */
  casual: number;
}

const GAMES = 24;
const TURNS = 80;

/** Whether dropping the block there would make it start filling. */
function pours(sim: Sim, move: Move): boolean {
  const { color, w } = sim.level.blocks[move.block];
  return sim.level.trays.some((t, i) => {
    if (move.y !== t.y + t.h) return false;
    const from = (Math.max(move.x, t.x) - t.x) * G;
    const to = (Math.min(move.x + w, t.x + t.w) - t.x) * G;
    const row = sim.sand[i].length - t.w * G;
    return from < to && sim.sand[i].subarray(row + from, row + to).includes(color);
  });
}

function allMoves(sim: Sim): Move[] {
  return sim.level.blocks.flatMap((_, b) => reachable(sim, b));
}

export function rate(level: LevelDef, solution: readonly Move[]): Difficulty {
  const sim = new Sim(level);
  sim.settle();
  const start = sim.snapshot();

  let run = 0;
  let quiet = 0;
  let restraint = 0;
  for (const move of solution) {
    const pouring = pours(sim, move);
    if (!pouring && allMoves(sim).some((m) => pours(sim, m))) restraint++;
    run = pouring ? 0 : run + 1;
    quiet = Math.max(quiet, run);
    applyMove(sim, move);
    sim.settle();
  }

  let seed = 1;
  const pick = <T>(from: readonly T[]): T => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return from[Math.floor((seed / 2 ** 32) * from.length)];
  };
  let wins = 0;
  for (let game = 0; game < GAMES; game++) {
    sim.restore(start);
    let previous = -1;
    for (let turn = 0; turn < TURNS && !sim.isWon(); turn++) {
      const moves = allMoves(sim);
      if (moves.length === 0) break;
      const good = moves.filter((m) => pours(sim, m));
      const fresh = moves.filter((m) => m.block !== previous);
      const move = pick(good.length ? good : fresh.length ? fresh : moves);
      previous = move.block;
      applyMove(sim, move);
      sim.settle();
    }
    if (sim.isWon()) wins++;
  }
  return { moves: solution.length, quiet, restraint, casual: wins / GAMES };
}
