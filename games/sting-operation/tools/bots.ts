/** Players without hands. They show whether a level can be won and lost, not whether it is fun. */
import { type Command, type ItemKind, ITEMS, type Level, Sim, statsOf } from '../src/sim';

export type Recording = [tick: number, command: Command][];

export interface Result {
  readonly won: boolean;
  readonly wave: number;
  readonly left: number;
  readonly seconds: number;
  /** Slices picked up by wasps, and put back by the player. */
  readonly grabbed: number;
  readonly rescued: number;
  readonly bought: Partial<Record<ItemKind, number>>;
  readonly recording: Recording;
  readonly hash: string;
}

type Give = (c: Command) => boolean;
export type Bot = (sim: Sim, give: Give) => void;

/** How long a person takes to notice something and tap it. */
const REACT = 45;
const TOO_LONG = 60 * 60 * 15;

export function play(level: Level, bot: Bot, seed?: number): Result {
  const sim = new Sim(level, seed);
  const recording: Recording = [];
  const bought: Partial<Record<ItemKind, number>> = {};
  const seen = new Map<string, number>();
  let grabbed = 0;
  let rescued = 0;
  while (sim.phase !== 'won' && sim.phase !== 'lost' && sim.tick < TOO_LONG) {
    const now: Command[] = [];
    // Each command is worked out on its own tick, so that it is judged against the state it will meet.
    const give: Give = (c) => {
      if (now.length > 0 || !sim.allows(c)) return false;
      now.push(c);
      recording.push([sim.tick + 1, c]);
      if (c.do === 'place') bought[c.item] = (bought[c.item] ?? 0) + 1;
      return true;
    };
    const later = (key: string, ready: boolean, c: Command): void => {
      if (!ready) seen.delete(key);
      else if (!seen.has(key)) seen.set(key, sim.tick);
      else if (sim.tick - seen.get(key)! >= REACT && give(c)) seen.delete(key);
    };
    sim.slices.forEach((s, i) => later(`slice ${i}`, s.is === 'dropped', { do: 'rescue', slice: i }));
    for (const [spot, it] of sim.placed)
      later(`jar ${spot}`, it.held > 0 && it.held >= statsOf(it).holds, { do: 'empty', spot });
    if (now.length === 0) bot(sim, give);
    sim.step(now);
    for (const h of sim.happened) {
      if (h.is === 'grabbed') grabbed++;
      if (h.is === 'rescued') rescued++;
    }
  }
  return {
    won: sim.phase === 'won',
    wave: sim.wave,
    left: sim.safe,
    seconds: Math.round(sim.tick / 60),
    grabbed,
    rescued,
    bought,
    recording,
    hash: sim.hash(),
  };
}

export function replay(level: Level, recording: Recording): Sim {
  const sim = new Sim(level);
  let i = 0;
  while (sim.phase !== 'won' && sim.phase !== 'lost' && sim.tick < TOO_LONG) {
    const now: Command[] = [];
    for (; i < recording.length && recording[i][0] === sim.tick + 1; i++) now.push(recording[i][1]);
    sim.step(now);
  }
  return sim;
}

const toCake = (sim: Sim, spot: number): number => {
  const s = sim.level.spots[spot];
  return Math.hypot(s.x - sim.level.cake.x, s.y - sim.level.cake.y);
};

/** Buys down a list, over and over, putting each thing on the first free spot in `order`. */
const buyer =
  (kinds: readonly ItemKind[], order: (sim: Sim) => number[]): Bot =>
  (sim, give) => {
    const want = kinds[sim.placed.size % kinds.length];
    const spot = order(sim).find((s) => !sim.placed.has(s));
    if (spot !== undefined && sim.crumbs >= ITEMS[want].price) give({ do: 'place', item: want, spot });
    else if (sim.phase === 'build') give({ do: 'wave' });
  };

const all = (sim: Sim): number[] => sim.level.spots.map((_, i) => i);
const inside: readonly ItemKind[] = ['icing', 'newspaper', 'icing', 'jar'];

/** Piles everything up beside the cake. */
export const cluster = buyer(inside, (sim) => all(sim).sort((a, b) => toCake(sim, a) - toCake(sim, b)));
/** Spreads out, taking no notice of where wasps go. */
export const spread = buyer(inside, (sim) => all(sim).sort((a, b) => ((a * 7) % 17) - ((b * 7) % 17)));
export const gunsOnly = buyer(['icing'], (sim) => all(sim).sort((a, b) => toCake(sim, a) - toCake(sim, b)));
/** Presses the button and hopes. */
export const idle: Bot = (_sim, give) => void give({ do: 'wave' });

/** How many cells of the likely routes a thing on a spot would cover. Both ways count: carriers have to get home. */
function cover(sim: Sim, kind: ItemKind, spot: number): number {
  const { ways, home } = sim.forecast();
  const seen = sim.view(ITEMS[kind].range, spot);
  const { room } = sim;
  const at = sim.level.spots[spot];
  let n = 0;
  for (const way of [...ways, home])
    for (const c of way)
      if (seen[c] && Math.hypot(room.x(c) - at.x, room.y(c) - at.y) <= ITEMS[kind].range) n += way === home ? 0.7 : 1;
  return n / ITEMS[kind].price;
}

/** Looks at the predicted route before each wave, and moves whatever is no longer near it. */
export const adaptive = (): Bot => {
  let planned = -1;
  let moves = 0;
  return (sim, give) => {
    if (planned !== sim.wave) {
      planned = sim.wave;
      moves = 0;
    }
    const free = all(sim).filter((s) => !sim.placed.has(s));
    const best = (kind: ItemKind): [number, number] => {
      let spot = -1;
      let score = 0;
      for (const s of free) {
        const c = cover(sim, kind, s);
        if (c > score) [spot, score] = [s, c];
      }
      return [spot, score];
    };
    if (sim.phase === 'build' && moves < 8) {
      for (const [from, it] of sim.placed) {
        const [spot, score] = best(it.kind);
        if (spot >= 0 && score > cover(sim, it.kind, from) * 1.3 && give({ do: 'move', from, spot })) {
          moves++;
          return;
        }
      }
    }
    const has = (k: ItemKind) => [...sim.placed.values()].filter((i) => i.kind === k).length;
    const want: ItemKind =
      has('icing') < 2
        ? 'icing'
        : has('jar') < has('icing') / 2
          ? 'jar'
          : has('newspaper') < has('icing') / 2
            ? 'newspaper'
            : 'icing';
    if (sim.crumbs >= ITEMS[want].price && (sim.phase === 'build' || sim.tick % 30 === 0)) {
      const [spot] = best(want);
      if (spot >= 0 && give({ do: 'place', item: want, spot })) return;
    }
    if (sim.phase === 'build') give({ do: 'wave' });
  };
};

export const BOTS: Readonly<Record<string, () => Bot>> = {
  idle: () => idle,
  cluster: () => cluster,
  spread: () => spread,
  'guns only': () => gunsOnly,
  adaptive,
};
