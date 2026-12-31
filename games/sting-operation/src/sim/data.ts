import type { ItemKind, WaspKind } from './types';

/** What something can do at one stage of its life. Anything it has no use for is 0. Times are in ticks. */
export interface Stats {
  /** In cells, from the middle of the spot. */
  readonly range: number;
  readonly damage: number;
  readonly reload: number;
  /** How much a kill by this frightens the swarm. Guns are loudest. */
  readonly fear: number;
  /** How fast it turns to aim, about in radians a tick. */
  readonly turn: number;
  /** Cells a second, for whatever it throws. */
  readonly speed: number;
  /** Shots at once, and how far to each side they fan out. */
  readonly pellets: number;
  readonly spread: number;
  /** How hard a hit, or the wind, shoves. */
  readonly push: number;
  /** How far round the middle of a hit it does harm. */
  readonly splash: number;
  /** Time between starting a swing and it landing. */
  readonly windup: number;
  /** Extra wasps one shot can bounce to. */
  readonly bounce: number;
  /** Extra blasts straight after the first. */
  readonly burst: number;
  /** Wasps a jar holds, and how often it lets a dead one out of the bottom. */
  readonly holds: number;
  readonly drain: number;
  /** How much dearer a route is beside a candle, and how much danger nearby fades each time. */
  readonly strength: number;
  readonly calm: number;
  /** How long a slowing lasts. */
  readonly slow: number;
}

export interface Step {
  readonly name: string;
  readonly text: string;
  readonly price: number;
}

export interface Item extends Stats {
  readonly name: string;
  readonly about: string;
  readonly price: number;
  /** The basic upgrade, then the two finals. */
  readonly steps: readonly [Step, Step, Step];
  /** What it can do when new, with the basic upgrade, and as either final. */
  readonly tiers: readonly [Stats, Stats, Stats, Stats];
}

const NONE: Stats = {
  range: 0,
  damage: 0,
  reload: 0,
  fear: 0,
  turn: 0,
  speed: 0,
  pellets: 1,
  spread: 0,
  push: 0,
  splash: 0,
  windup: 0,
  bounce: 0,
  burst: 0,
  holds: 0,
  drain: 0,
  strength: 0,
  calm: 0,
  slow: 0,
};

type Change = Step & { readonly to: Partial<Stats> };

function item(name: string, about: string, price: number, base: Partial<Stats>, steps: [Change, Change, Change]): Item {
  const first = { ...NONE, ...base };
  const second = { ...first, ...steps[0].to };
  const tiers = [first, second, { ...second, ...steps[1].to }, { ...second, ...steps[2].to }] as const;
  return { name, about, price, ...first, steps, tiers };
}

export const ITEMS: Readonly<Record<ItemKind, Item>> = {
  icing: item(
    'Icing gun',
    'Quick and accurate, but weak.',
    50,
    { range: 4.4, damage: 1, reload: 17, fear: 0.55, turn: 0.13, speed: 13 },
    [
      { name: 'Bigger bag', text: 'Fires faster.', price: 40, to: { reload: 12 } },
      { name: 'Star nozzle', text: 'Three streams at once.', price: 90, to: { pellets: 3, spread: 0.2 } },
      { name: 'Royal icing', text: 'Harder, and bounces to a second wasp.', price: 90, to: { damage: 1.7, bounce: 1 } },
    ],
  ),
  newspaper: item(
    'Newspaper',
    'Slow and short. Hits hard, and hits wasps close together.',
    40,
    { range: 2.1, damage: 5, reload: 78, fear: 0.3, turn: 0.16, windup: 14, splash: 0.95 },
    [
      { name: 'Tighter roll', text: 'Swings faster.', price: 30, to: { reload: 54 } },
      { name: 'Broadsheet', text: 'Hits everything in front of it.', price: 80, to: { splash: 1.7, range: 2.4 } },
      { name: 'Sunday edition', text: 'One enormous whack.', price: 80, to: { damage: 16, reload: 80, windup: 20 } },
    ],
  ),
  jar: item(
    'Jam jar',
    'Wasps with a sweet tooth fly in and stay. Tap it to empty when full.',
    25,
    { range: 2.6, holds: 4, fear: 0.1 },
    [
      { name: 'Bigger jar', text: 'Holds 7.', price: 25, to: { holds: 7 } },
      { name: 'Chutney', text: 'Smells much further.', price: 55, to: { range: 4.6 } },
      { name: 'Trapdoor lid', text: 'Slowly empties itself.', price: 55, to: { drain: 150 } },
    ],
  ),
  candle: item('Candle', 'Does no harm, but wasps would rather go round it.', 20, { range: 3.2, strength: 2.4 }, [
    { name: 'Second wick', text: 'Reaches further.', price: 20, to: { range: 4.2 } },
    { name: 'Storm lantern', text: 'Strong enough to shut a doorway.', price: 45, to: { strength: 4 } },
    { name: 'Incense', text: 'Also makes them forget danger nearby.', price: 45, to: { calm: 0.07 } },
  ]),
  shotgun: item(
    'Salt shotgun',
    'Short range and a wide spread. Knocks wasps back.',
    60,
    { range: 3, damage: 1.2, reload: 80, fear: 0.6, turn: 0.1, speed: 12, pellets: 6, spread: 0.45, push: 4 },
    [
      { name: 'More salt', text: 'Two more grains a shot.', price: 45, to: { pellets: 9 } },
      {
        name: 'Rock salt',
        text: 'Tighter, longer and harder.',
        price: 95,
        to: { spread: 0.2, range: 4.2, push: 7, damage: 1.6 },
      },
      { name: 'Double barrel', text: 'Two blasts, then a longer reload.', price: 95, to: { burst: 1, reload: 105 } },
    ],
  ),
  spray: item(
    'Spray bottle',
    'Slows everything it wets. Does no harm.',
    35,
    { range: 2.7, reload: 110, slow: 130, turn: 0.12, splash: 1.3 },
    [
      { name: 'Bigger bottle', text: 'Wets a wider patch, further away.', price: 30, to: { range: 3.4, splash: 1.7 } },
      { name: 'Garden sprayer', text: 'Hardly ever stops.', price: 70, to: { reload: 35 } },
      { name: 'Lemonade', text: 'Sticky, so it lasts far longer.', price: 70, to: { slow: 330 } },
    ],
  ),
};

/** Things that aim, and can be told whom to aim at. */
export const isGun = (kind: ItemKind | undefined): boolean => kind === 'icing' || kind === 'shotgun';

export const JAR = { reach: 0.55, smell: 0.9 } as const;

export interface WaspStats {
  readonly health: number;
  /** Cells a second. */
  readonly speed: number;
  readonly pay: number;
}

export const WASPS: Readonly<Record<WaspKind, WaspStats>> = {
  worker: { health: 8, speed: 1.75, pay: 5 },
  scout: { health: 6, speed: 2.9, pay: 6 },
};
/** A slice is heavy. */
export const LADEN = 0.72;
/** How fast a wet wasp flies. */
export const WET = 0.5;
/** How likely a worker is to fall for jam. */
export const SWEET_TOOTH = 0.6;
