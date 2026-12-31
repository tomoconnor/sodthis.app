import type { Level } from '../src/sim/level';
import type { InputLog } from '../src/sim/replay';
import { Sim } from '../src/sim/sim';
import { OPEN } from '../src/sim/terrain';
import { CELL, MUZZLE_Y, TICK_RATE } from '../src/sim/constants';

export interface Outcome {
  won: boolean;
  seconds: number;
  /** Fraction of the player's health left. */
  health: number;
  /** Fraction of the horde killed. */
  killed: number;
  log: InputLog;
}

export type Bot = (sim: Sim) => number;

export function play(level: Level, bot: Bot, agentCap?: number): Outcome {
  const sim = new Sim(level, { agentCap });
  const log: [number, number][] = [];
  let last = NaN;
  while (sim.status === 'playing') {
    const x = Math.round(bot(sim) * 100) / 100;
    if (x !== last) log.push([sim.tick + 1, x]);
    last = x;
    sim.aim(x);
    sim.step();
  }
  return {
    won: sim.status === 'won',
    seconds: sim.tick / TICK_RATE,
    health: sim.health / level.player.health,
    killed: sim.ledger.cancelled / level.horde.size,
    log,
  };
}

/** Never moves off the middle. */
export const centre =
  (level: Level): Bot =>
  () =>
    level.field.width / 2;

/** One aim point per distinct column of gates. */
export function lanes(level: Level): number[] {
  return [...new Set(level.gates.map((g) => g.x + g.w / 2))].sort((a, b) => a - b);
}

function worth(level: Level, x: number): number {
  return level.gates.reduce((n, g) => (x >= g.x && x <= g.x + g.w ? n * g.multiplier : n), 1);
}

function isOpen(sim: Sim, x: number): boolean {
  const top = Math.max(...sim.gates.map((g) => g.y));
  for (let y = MUZZLE_Y; y < top; y += CELL) if (sim.terrain.kind[sim.terrain.cellAt(x, y)] !== OPEN) return false;
  return true;
}

/** The clear way through nearest to x within 2.5 units, as a player would see it, or NaN. */
function gapNear(sim: Sim, x: number): number {
  for (let d = 0; d <= 2.5; d += CELL) {
    // Cell centres, so the aim is well inside the gap.
    for (const g of [x + d, x - d]) {
      const mid = (Math.floor(g / CELL) + 0.5) * CELL;
      if (isOpen(sim, mid) && worth(sim.level, mid) === worth(sim.level, x)) return mid;
    }
  }
  return NaN;
}

/** Always feeds the most valuable lane that is open now. Never invests in cutting. */
export function greedy(level: Level): Bot {
  const options = lanes(level);
  let x = level.field.width / 2;
  return (sim) => {
    if (sim.tick % 15 === 0) {
      let best = 0;
      for (const o of options) {
        if (isOpen(sim, o) && worth(level, o) > best) {
          best = worth(level, o);
          x = o;
        }
      }
    }
    return x;
  };
}

/**
 * A schedule a person could follow: optionally defend first, send a cutting
 * team into one lane, defend in another while they work, then move back for
 * good once the way through is open.
 */
export interface Plan {
  target: number;
  defend: number;
  defendFirst: number;
  teamSeconds: number;
}

export function follow(plan: Plan): Bot {
  let gap = NaN;
  return (sim) => {
    const t = sim.tick / TICK_RATE - plan.defendFirst;
    if (t < 0) return plan.defend;
    if (sim.tick % 5 === 0 && Number.isNaN(gap)) gap = gapNear(sim, plan.target);
    if (!Number.isNaN(gap)) return gap;
    return t < plan.teamSeconds ? plan.target : plan.defend;
  };
}

/** The same plan from a distracted player: 1.5 s late to every decision, with a hand that wanders by a unit. */
export function clumsy(level: Level, plan: Plan): Bot {
  const inner = follow(plan);
  const queue: number[] = new Array(Math.round(1.5 * TICK_RATE)).fill(level.cannon.startX);
  return (sim) => {
    queue.push(inner(sim));
    const u = (sim.tick / TICK_RATE / 2.3) % 1;
    return queue.shift()! + (u < 0.5 ? 4 * u - 1 : 3 - 4 * u);
  };
}

/** An unsteady hand and a 1 s reaction time, applied to any bot. */
function human(level: Level, inner: Bot): Bot {
  const queue: number[] = new Array(TICK_RATE).fill(level.cannon.startX);
  return (sim) => {
    queue.push(inner(sim));
    const u = (sim.tick / TICK_RATE / 2.3) % 1;
    return queue.shift()! + (u < 0.5 ? 3 * u - 0.75 : 2.25 - 3 * u);
  };
}

/**
 * First-time players who have not been told the answer. Each picks a hedged lane
 * and has one ordinary bad habit. A level that beats these is too hard, whatever
 * a planned run can do.
 */
export function novices(level: Level): { name: string; bot: () => Bot }[] {
  const fresh = new Sim(level);
  const options = lanes(level).sort((a, b) => worth(level, b) - worth(level, a));
  const shut = options.filter((x) => !isOpen(fresh, x));
  const open = options.find((x) => isOpen(fresh, x)) ?? level.field.width / 2;
  const rich = shut[0] ?? options[0];
  const seconds = (sim: Sim) => sim.tick / TICK_RATE;
  const habits: { name: string; bot: () => Bot }[] = [
    { name: 'stubborn', bot: () => () => rich },
    { name: 'dithers 10s', bot: () => (sim) => (seconds(sim) < 10 ? open : rich) },
    { name: 'swaps every 5s', bot: () => (sim) => (seconds(sim) % 10 < 5 ? open : rich) },
    {
      name: 'small team, back late',
      bot: () => {
        let openedAt = Infinity;
        return (sim) => {
          if (openedAt === Infinity && !Number.isNaN(gapNear(sim, rich))) openedAt = seconds(sim);
          return seconds(sim) < 6 || seconds(sim) > openedAt + 5 ? rich : open;
        };
      },
    },
  ];
  return habits.map(({ name, bot }) => ({ name, bot: () => human(level, bot()) }));
}

/** Picks the second most valuable hedged lane, if there is one, and stays. */
export function otherLane(level: Level): Bot | null {
  const fresh = new Sim(level);
  const shut = lanes(level)
    .sort((a, b) => worth(level, b) - worth(level, a))
    .filter((x) => !isOpen(fresh, x));
  return shut.length > 1 ? human(level, () => shut[1]) : null;
}

export const hold = (x: number): Plan => ({ target: x, defend: x, defendFirst: 0, teamSeconds: Infinity });

export const score = (o: Outcome): number => (o.won ? 10 + o.health - o.seconds / 1000 : o.killed);

/**
 * Plans lane choices over time by playing candidate schedules in the sim. Uses
 * the real agent cap: with fewer agents, crowds are narrower and results differ.
 */
export function search(level: Level): { plan: Plan; outcome: Outcome; oneLaneWins: boolean } {
  const fresh = new Sim(level);
  // Most promising first, since the search stops at the first plan that wins cleanly.
  const options = lanes(level).sort((a, b) => worth(level, b) - worth(level, a));
  const defences = [...options].sort((a, b) => Number(isOpen(fresh, b)) - Number(isOpen(fresh, a)));
  const plans: Plan[] = options.map(hold);
  for (const target of options) {
    if (isOpen(fresh, target)) continue;
    for (const defend of defences) {
      if (defend === target) continue;
      for (const teamSeconds of [12, 7, 3]) plans.push({ target, defend, defendFirst: 0, teamSeconds });
      plans.push({ target, defend, defendFirst: 8, teamSeconds: 7 });
    }
  }
  let best: { plan: Plan; outcome: Outcome; rank: number } | null = null;
  let oneLaneWins = false;
  for (const plan of plans) {
    const outcome = play(level, follow(plan));
    if (outcome.won && plan.target === plan.defend) oneLaneWins = true;
    // A win must repeat on another seed before it counts as a good plan rather than a lucky one.
    const second = outcome.won ? play({ ...level, seed: level.seed + 1 }, follow(plan)) : null;
    const rank = score(outcome) + (second ? score(second) : 0);
    if (!best || rank > best.rank) best = { plan, outcome, rank };
    if (outcome.health === 1 && second?.won && second.health === 1) break; // cannot be bettered in any way that matters
  }
  return { plan: best!.plan, outcome: best!.outcome, oneLaneWins };
}
