import { AIM_MAX, breakable, playShot, Sim, type LevelDef, type Shot, type Snapshot } from '../src/sim';

export interface SolveOptions {
  /** Gap between the aims tried for each volley. Only 1 tries them all. */
  readonly step?: number;
  /** Positions kept after each volley. */
  readonly beam?: number;
  /** Most volleys to simulate before giving up. */
  readonly maxRuns?: number;
  /** Keep looking for a more forgiving solution until every shot has at least this many winning aims in a row. */
  readonly minWindow?: number;
}

/**
 * solved: `shots` wins. exhausted: every aim of every volley was tried and none wins,
 * without recalling balls early. limit: gave up first, which proves nothing.
 */
export type Status = 'solved' | 'exhausted' | 'limit';

export interface SolveResult {
  readonly status: Status;
  readonly shots: Shot[];
  /** For each shot, how many aims in a row around it still win with the other shots unchanged. Counts up to 81. */
  readonly windows: number[];
  readonly runs: number;
}

interface Node {
  readonly state: Snapshot;
  readonly shots: Shot[];
}

interface Child extends Node {
  readonly aim: number;
  readonly outcome: string;
  readonly score: number;
}

export function wins(level: LevelDef, shots: readonly Shot[]): boolean {
  const sim = new Sim(level);
  for (const s of shots) if (!playShot(sim, s)) break;
  return sim.phase === 'won';
}

/** A level needs a solution whose every shot has this many winning aims in a row: about 1.5 to 2.5 degrees. */
export const MIN_WINDOW = 11;

/** Far enough either side to call a shot easy. */
const REACH = 40;

/** The run of winning aims around shot `i`, both ends included, looking at most REACH each way. */
export function winningRange(level: LevelDef, shots: readonly Shot[], i: number): { from: number; to: number } {
  const sim = new Sim(level);
  for (const s of shots.slice(0, i)) playShot(sim, s);
  const before = sim.snapshot();
  const ok = (aim: number): boolean => {
    if (Math.abs(aim) > AIM_MAX) return false;
    sim.restore(before);
    for (const s of [{ ...shots[i], aim }, ...shots.slice(i + 1)]) if (!playShot(sim, s)) break;
    return sim.phase === 'won';
  };
  let { aim: from } = shots[i];
  let to = from;
  while (shots[i].aim - from < REACH && ok(from - 1)) from--;
  while (to - shots[i].aim < REACH && ok(to + 1)) to++;
  return { from, to };
}

export const windows = (level: LevelDef, shots: readonly Shot[]): number[] =>
  shots.map((_, i) => {
    const { from, to } = winningRange(level, shots, i);
    return to - from + 1;
  });

/** Moves each shot to the middle of its winning range, last shot first. */
function centre(level: LevelDef, shots: readonly Shot[]): Shot[] {
  const out = [...shots];
  for (let i = out.length - 1; i >= 0; i--) {
    const { from, to } = winningRange(level, out, i);
    const moved = [...out];
    moved[i] = { ...out[i], aim: Math.round((from + to) / 2) };
    if (wins(level, moved)) out[i] = moved[i];
  }
  return out;
}

/** What a player would call the same result: what broke, and roughly how damaged the rest is. */
function outcomeOf(sim: Sim): string {
  let s = `${sim.phase}`;
  sim.level.bricks.forEach((b, i) => {
    if (!breakable(b) || b.hp > 300) return;
    s += Math.ceil((sim.hp[i] * 4) / b.hp);
  });
  return `${s} ${Math.round((8 * sim.water.drained) / sim.totalWater)}`;
}

function scoreOf(sim: Sim): number {
  let damage = 0;
  sim.level.bricks.forEach((b, i) => {
    if (breakable(b) && b.hp <= 300) damage += 1 - sim.hp[i] / b.hp;
  });
  return damage + (3 * sim.water.used) / sim.level.fire.need - (3 * sim.water.drained) / sim.totalWater;
}

/** Sweeps every aim for each volley, then keeps the most promising positions for the next. */
export function solve(level: LevelDef, options: SolveOptions = {}): SolveResult {
  const { step = 4, beam = 12, maxRuns = 20000, minWindow = 1 } = options;
  const sim = new Sim(level);
  let nodes: Node[] = [{ state: sim.snapshot(), shots: [] }];
  let complete = step === 1;
  let runs = 0;
  let best: { shots: Shot[]; windows: number[] } | null = null;
  const seen = new Set<string>();

  for (let volley = 0; volley < level.volleys && nodes.length > 0; volley++) {
    const next: (Child & { width: number })[] = [];
    for (const node of nodes) {
      const children: Child[] = [];
      for (let aim = -Math.floor(AIM_MAX / step) * step; aim <= AIM_MAX; aim += step) {
        if (runs >= maxRuns) {
          complete = false;
          break;
        }
        runs++;
        sim.restore(node.state);
        playShot(sim, { aim });
        children.push({
          state: sim.snapshot(),
          shots: [...node.shots, { aim }],
          aim,
          outcome: outcomeOf(sim),
          score: scoreOf(sim),
        });
      }
      // Neighbouring aims with the same outcome form one group; its middle is the shot to try.
      for (let i = 0; i < children.length; ) {
        let end = i;
        while (end + 1 < children.length && children[end + 1].outcome === children[i].outcome) end++;
        const width = end - i + 1;
        const middle = i + (width >> 1);
        for (let k = i; k <= end; k++) next.push({ ...children[k], width: k === middle ? width : 0 });
        i = end + 1;
      }
    }

    const won = next.filter((c) => c.state.phase === 'won' && c.width > 0).sort((a, b) => b.width - a.width);
    for (const c of won.slice(0, 6)) {
      const shots = centre(level, c.shots);
      const w = windows(level, shots);
      if (!best || Math.min(...w) > Math.min(...best.windows)) best = { shots, windows: w };
    }
    if (best && Math.min(...best.windows) >= minWindow) break;

    // Different aims often end in exactly the same position, and only one of those is worth keeping.
    const open = next.filter((c) => {
      if (c.state.phase !== 'aim') return false;
      const { hp, vol, pickups, volleysLeft, rng } = c.state;
      const key = `${volleysLeft} ${rng} ${pickups.join('')} ${hp.join()} ${vol.join('')}`;
      return !seen.has(key) && !!seen.add(key);
    });
    open.sort((a, b) => b.score + b.width * 0.02 - (a.score + a.width * 0.02));
    const kept: Child[] = [];
    const perOutcome = new Map<string, number>();
    for (const c of open.length <= beam ? open : open.filter((o) => o.width > 0)) {
      const n = perOutcome.get(c.outcome) ?? 0;
      if (kept.length >= beam || (n >= 2 && open.length > beam)) continue;
      perOutcome.set(c.outcome, n + 1);
      kept.push(c);
    }
    if (kept.length < open.length) complete = false;
    nodes = kept;
    if (runs >= maxRuns) break;
  }
  if (best) return { status: 'solved', ...best, runs };
  return { status: complete ? 'exhausted' : 'limit', shots: [], windows: [], runs };
}
