/** Players without hands. They show whether a level can be won and lost, not whether it is fun. */
import {
  type Command,
  type Forecast,
  type Group,
  inBeam,
  isElectric,
  isGun,
  isPointed,
  type ItemKind,
  ITEMS,
  type Level,
  type Placed,
  Sim,
  type Stats,
  statsOf,
  WASPS,
  WAYS,
} from '../src/sim';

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
  /** Wasps killed by each kind of thing, and how many times it was upgraded. */
  readonly kills: Partial<Record<ItemKind, number>>;
  readonly upgraded: Partial<Record<ItemKind, number>>;
  /** Crumbs never spent, and times the breaker went. */
  readonly spare: number;
  readonly trips: number;
  readonly recording: Recording;
  readonly hash: string;
}

type Give = (c: Command) => boolean;
export type Bot = (sim: Sim, give: Give) => void;

/** How long a person takes to notice something and tap it. */
const REACT = 75;
const TOO_LONG = 60 * 60 * 20;

export function play(level: Level, bot: Bot, seed?: number): Result {
  const sim = new Sim(level, seed);
  const recording: Recording = [];
  const bought: Partial<Record<ItemKind, number>> = {};
  const seen = new Map<string, number>();
  let grabbed = 0;
  let rescued = 0;
  let trips = 0;
  const kills: Partial<Record<ItemKind, number>> = {};
  const upgraded: Partial<Record<ItemKind, number>> = {};
  while (sim.phase !== 'won' && sim.phase !== 'lost' && sim.tick < TOO_LONG) {
    const now: Command[] = [];
    // Each command is worked out on its own tick, so that it is judged against the state it will meet.
    const give: Give = (c) => {
      if (now.length > 0 || !sim.allows(c)) return false;
      now.push(c);
      recording.push([sim.tick + 1, c]);
      if (c.do === 'place') bought[c.item] = (bought[c.item] ?? 0) + 1;
      if (c.do === 'upgrade') {
        const { kind } = sim.placed.get(c.spot)!;
        upgraded[kind] = (upgraded[kind] ?? 0) + 1;
      }
      return true;
    };
    const later = (key: string, ready: boolean, c: Command): void => {
      if (!ready) seen.delete(key);
      else if (!seen.has(key)) seen.set(key, sim.tick);
      else if (sim.tick - seen.get(key)! >= REACT && give(c)) seen.delete(key);
    };
    sim.slices.forEach((s, i) => later(`slice ${i}`, s.is === 'dropped', { do: 'rescue', slice: i }));
    for (const [spot, it] of sim.placed)
      later(`jar ${spot}`, it.kind === 'jar' && it.held >= statsOf(it).holds, { do: 'empty', spot });
    later('fuse', sim.allows({ do: 'fuse' }), { do: 'fuse' });
    if (now.length === 0) bot(sim, give);
    sim.step(now);
    for (const h of sim.happened) {
      if (h.is === 'grabbed') grabbed++;
      if (h.is === 'rescued') rescued++;
      if (h.is === 'tripped') trips++;
    }
  }
  for (const it of sim.placed.values()) kills[it.kind] = (kills[it.kind] ?? 0) + it.kills;
  return {
    won: sim.phase === 'won',
    wave: sim.wave,
    left: sim.safe,
    seconds: Math.round(sim.tick / 60),
    grabbed,
    rescued,
    bought,
    kills,
    upgraded,
    spare: sim.crumbs,
    trips,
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

const all = (sim: Sim): number[] => sim.level.spots.map((_, i) => i);
const free = (sim: Sim): number[] => all(sim).filter((s) => !sim.placed.has(s));
const toCake = (sim: Sim, spot: number): number => {
  const s = sim.level.spots[spot];
  return Math.hypot(s.x - sim.level.cake.x, s.y - sim.level.cake.y);
};

/** The likely routes, as cells with how much each matters. Both ways count: carriers have to get home. */
type Routes = Map<number, number>;
const routesOf = ({ ways, home }: Forecast): Routes => {
  const cells: Routes = new Map();
  const add = (way: readonly number[], n: number): void => {
    for (const c of way) cells.set(c, (cells.get(c) ?? 0) + n);
  };
  for (const w of ways) add(w, 1);
  add(home, 0.7);
  return cells;
};

/** How much of the routes something would reach from a spot, and the best way to point it. */
function cover(sim: Sim, routes: Routes, kind: ItemKind, s: Stats, spot: number): [score: number, way: number] {
  const at = sim.level.spots[spot];
  const { room } = sim;
  const seen = sim.view(s.range, spot, kind === 'toaster');
  let best = 0;
  let to = 0;
  for (let way = 0; way < (isPointed(kind) ? WAYS.length : 1); way++) {
    let n = 0;
    for (const [c, worth] of routes) {
      const [x, y] = [room.x(c), room.y(c)];
      if (!seen[c] || Math.hypot(x - at.x, y - at.y) > s.range) continue;
      if (isPointed(kind) && !inBeam(at, WAYS[way], s.range, s.spread, x, y)) continue;
      n += worth;
    }
    if (n > best) [best, to] = [n, way];
  }
  return [best, to];
}

/** Roughly how much harm a second something does to a mix of wasps, counting the ones it hits together. */
function harm(kind: ItemKind, s: Stats, wave: readonly Group[]): number {
  let total = 0;
  let sum = 0;
  for (const g of wave) {
    const { health, hide, speed } = WASPS[g.wasp];
    const weight = g.count * health;
    const hit = (d: number): number => Math.min(health, Math.max(d - hide, d / 5));
    // How many of these come past together.
    const crowd = g.every < 60 ? 2 : g.every < 100 ? 1.4 : 1;
    const each = 60 / (s.reload + s.windup + 1);
    let n = 0;
    if (kind === 'icing') n = hit(s.damage) * (s.pellets === 3 ? 1.6 : 1) * (1 + s.bounce * 0.6) * each;
    if (kind === 'shotgun') n = hit(s.damage) * s.pellets * 0.5 * (1 + s.burst) * each;
    if (kind === 'spud') n = (hit(s.damage) + s.chips * 0.35 * hit(5)) * each;
    if (kind === 'toaster')
      n =
        (hit(s.damage) * s.pellets ** 0.6 * s.splash * 0.37 + s.burns * 0.03) * crowd * each * Math.min(1, 1.6 / speed);
    if (kind === 'pin') n = hit(s.damage) * 1.8 * crowd * (s.back ? 1.6 : 1) * each;
    if (kind === 'newspaper') n = hit(s.damage) * (0.5 + s.splash * 0.5) * crowd * each;
    if (kind === 'zapper') n = hit(s.damage) * 1.3 * crowd * each;
    if (kind === 'microwave') n = s.damage * 110 * crowd * (s.windup / (s.windup + s.reload)) * (s.sweep > 0 ? 0.4 : 1);
    if (kind === 'jar')
      n = g.wasp === 'worker' || g.wasp === 'drunk' ? 1.1 * (s.holds / 4) * (s.range / 2.6) + s.drain / 200 : 0;
    // Slowing and hiding help everything else rather than doing harm.
    if (kind === 'spray') n = 2 * Math.min(1, s.slow / (s.reload + 60)) * crowd;
    if (kind === 'kettle') n = 6 * (s.windup / (s.windup + s.reload)) * crowd * (WASPS[g.wasp].bold ? 0 : 1);
    if (kind === 'fan') n = WASPS[g.wasp].bold ? 0 : 1.6;
    total += weight;
    sum += weight * n;
  }
  return sum / total;
}

/** Loud things are worth less where wasps are nervous. */
const calm = (sim: Sim, s: Stats): number => 1 - (0.5 * Math.min(1, s.fear) * Math.min(120, sim.level.nerves)) / 120;
/** One of these is a help. Four are not. */
const HELPERS: readonly ItemKind[] = ['jar', 'spray', 'fan', 'kettle', 'candle'];

type Pick = { readonly at: number; readonly c: Command; readonly price: number; readonly way: number };

/** How much more or less a bot likes each thing than its price and effect suggest. */
export type Taste = Partial<Record<ItemKind, number>>;

/** Everything it could buy, best value first. */
function options(
  sim: Sim,
  routes: Routes,
  kinds: readonly ItemKind[],
  where: readonly number[],
  thrift = true,
  taste: Taste = {},
): Pick[] {
  const wave = sim.level.waves[Math.min(sim.phase === 'build' ? sim.wave : sim.wave - 1, sim.level.waves.length - 1)];
  // Think of the wave after next too, or it is never ready for hornets.
  const mix = [...wave, ...(sim.level.waves[sim.wave + 1] ?? [])];
  const list: Pick[] = [];
  const room = sim.level.power > 0 && thrift ? sim.level.power - sim.demand : 1000;
  const count = (k: ItemKind): number => [...sim.placed.values()].filter((i) => i.kind === k).length;
  for (const kind of kinds) {
    const s = ITEMS[kind];
    if (s.watts > room) continue;
    const crowded = 1 + count(kind) * (HELPERS.includes(kind) ? 0.9 : 0.12);
    // Something has to do the killing before anything helps it.
    if (HELPERS.includes(kind) && sim.placed.size < 3) continue;
    const strength = (harm(kind, s, mix) * (taste[kind] ?? 1) * calm(sim, s)) / crowded;
    if (strength === 0) continue;
    for (const spot of where) {
      const [n, way] = cover(sim, routes, kind, s, spot);
      if (n > 0) list.push({ at: (n * strength) / s.price, c: { do: 'place', item: kind, spot }, price: s.price, way });
    }
  }
  for (const [spot, it] of sim.placed) {
    if (it.tier >= 2 || !kinds.includes(it.kind)) continue;
    const now = cover(sim, routes, it.kind, statsOf(it), spot)[0] * harm(it.kind, statsOf(it), mix);
    for (const to of it.tier === 0 ? ([1] as const) : ([2, 3] as const)) {
      const s = ITEMS[it.kind].tiers[to];
      if (s.watts - statsOf(it).watts > room) continue;
      const then = cover(sim, routes, it.kind, s, spot)[0] * harm(it.kind, s, mix);
      const { price } = ITEMS[it.kind].steps[to - 1];
      if (then > now)
        list.push({
          at: ((then - now) * (taste[it.kind] ?? 1)) / price,
          c: { do: 'upgrade', spot, to },
          price,
          way: it.way,
        });
    }
  }
  return list.sort((a, b) => b.at - a.at);
}

/** Buys what looks best for the routes, saving up for it if need be. `moves` lets it rearrange between waves. */
const thinker = (kindsOf: (sim: Sim) => readonly ItemKind[], moves: number, thrift = true, taste: Taste = {}): Bot => {
  let planned = -1;
  let moved = 0;
  let turned = 0;
  let routes: Routes = new Map();
  let seenAt = -1000;
  return (sim, give) => {
    const building = sim.phase === 'build';
    if (!building && sim.tick % 45 !== 0) return;
    if (planned !== sim.wave || building || sim.tick - seenAt > 300) {
      if (planned !== sim.wave) moved = turned = 0;
      planned = sim.wave;
      seenAt = sim.tick;
      routes = routesOf(sim.forecast());
    }
    // Point things that are pointing the wrong way.
    for (const [spot, it] of sim.placed) {
      if (!isPointed(it.kind)) continue;
      const [n, way] = cover(sim, routes, it.kind, statsOf(it), spot);
      if (n > 0 && way !== it.way && (building || it.reload === 0) && turned < 10 && give({ do: 'turn', spot, way })) {
        // A fan changes the routes it is pointed at, so this could go on for ever.
        turned++;
        return;
      }
    }
    if (building && moved < moves) {
      const score = (it: Placed, spot: number): number => cover(sim, routes, it.kind, statsOf(it), spot)[0];
      for (const [from, it] of sim.placed) {
        const now = score(it, from);
        let [spot, best] = [-1, now * 1.3 + 0.5];
        for (const s of free(sim)) if (score(it, s) > best) [spot, best] = [s, score(it, s)];
        if (spot >= 0 && give({ do: 'move', from, spot })) {
          moved++;
          return;
        }
      }
    }
    const list = options(sim, routes, kindsOf(sim), free(sim), thrift, taste);
    // Good enough and affordable beats perfect and too dear, but not by much.
    const pick = list.find((o) => o.price <= sim.crumbs && o.at > list[0].at * 0.7);
    if (pick && give(pick.c)) return;
    if (building) give({ do: 'wave' });
  };
};

/** Where something would reach most of the likely routes. */
export const bestSpot = (sim: Sim, kind: ItemKind): number => {
  const routes = routesOf(sim.forecast());
  const score = (s: number): number => cover(sim, routes, kind, ITEMS[kind], s)[0];
  return free(sim).reduce((a, b) => (score(b) > score(a) ? b : a));
};

/** Works through what the level sells, best first, putting it on the first free spot in `order`, then upgrades. */
const piler = (order: (sim: Sim) => number[]): Bot => {
  let next = 0;
  return (sim, give) => {
    if (sim.phase !== 'build' && sim.tick % 45 !== 0) return;
    const kinds = sim.level.items.filter((k) => k !== 'candle' && k !== 'fan' && k !== 'kettle');
    const spot = order(sim).find((s) => !sim.placed.has(s));
    const want = kinds[next % kinds.length];
    if (spot !== undefined && give({ do: 'place', item: want, spot })) {
      next++;
      return;
    }
    if (spot === undefined)
      for (const s of order(sim)) for (const to of [1, 2] as const) if (give({ do: 'upgrade', spot: s, to })) return;
    if (sim.phase === 'build') give({ do: 'wave' });
  };
};

/** Piles everything up beside the cake. */
export const cluster = (): Bot =>
  piler((sim) =>
    all(sim)
      .sort((a, b) => toCake(sim, a) - toCake(sim, b))
      .slice(0, 8),
  );
/** Spreads out, taking no notice of where wasps go. */
export const spread = (): Bot => piler((sim) => all(sim).sort((a, b) => ((a * 7) % 17) - ((b * 7) % 17)));
/** Guns where the wasps are going now, and never moved again. */
export const gunsOnly = (): Bot => thinker((sim) => sim.level.items.filter((k) => isGun(k) && !isElectric(k)), 0);
/** Everything with a plug, and no thought for the meter. */
export const electricOnly = (): Bot => thinker((sim) => sim.level.items.filter(isElectric), 0, false);
/** Presses the button and hopes. */
export const idle = (): Bot => (_sim, give) => void give({ do: 'wave' });
/** Looks at the predicted route before each wave, moves whatever is no longer near it, and minds the meter. */
export const adaptive = (taste: Taste = TASTE): Bot => thinker((sim) => sim.level.items, 8, true, taste);
/** Found by `npm run tastes`. */
const TASTE: Taste = {
  toaster: 2.6,
  newspaper: 1.4,
  icing: 1.3,
  shotgun: 1.2,
  pin: 1.2,
  kettle: 1.4,
  spud: 0.7,
  jar: 0.6,
  spray: 0.6,
  zapper: 0.5,
  microwave: 0.4,
};

export const BOTS: Readonly<Record<string, () => Bot>> = {
  idle,
  cluster,
  spread,
  'guns only': gunsOnly,
  'electric only': electricOnly,
  adaptive: () => adaptive(),
};
