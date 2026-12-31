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
  /** Power used while working, or 0 for things that need no plug. */
  readonly watts: number;
  /** Makes a carrier let go. */
  readonly loose: boolean;
  /** Pieces a shot breaks into when it hits. */
  readonly chips: number;
  /** How long a landing burns. */
  readonly burns: number;
  /** Steam let out each tick while a kettle pours it. */
  readonly steam: number;
  /** How fast it sweeps from side to side, or round. */
  readonly sweep: number;
  /** A pin that comes back, and one that nothing stops. */
  readonly back: boolean;
  readonly through: boolean;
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
  watts: 0,
  loose: false,
  chips: 0,
  burns: 0,
  steam: 0,
  sweep: 0,
  back: false,
  through: false,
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
  fan: item(
    'Desk fan',
    'Blows wasps and steam the way you point it. They brace after a while.',
    45,
    { range: 5, push: 0.34, spread: 0.3, watts: 2, turn: 0.05 },
    [
      { name: 'Faster blades', text: 'Blows harder.', price: 35, to: { push: 0.46 } },
      { name: 'Tower fan', text: 'Long and narrow.', price: 80, to: { range: 9, spread: 0.12, push: 0.5 } },
      { name: 'Oscillating', text: 'Sweeps from side to side.', price: 80, to: { sweep: 0.02, spread: 0.4 } },
    ],
  ),
  spud: item(
    'Spud gun',
    'Slow and long range. One heavy hit.',
    90,
    { range: 7.5, damage: 15, reload: 135, fear: 0.7, turn: 0.045, speed: 11 },
    [
      { name: 'Longer pipe', text: 'Shoots further and reloads faster.', price: 60, to: { range: 9, reload: 110 } },
      {
        name: 'King Edward',
        text: 'Harder, and makes them drop the cake.',
        price: 120,
        to: { damage: 24, loose: true },
      },
      { name: 'Chipper', text: 'Bursts into chips that hit what is behind.', price: 120, to: { chips: 6 } },
    ],
  ),
  toaster: item(
    'Toaster mortar',
    'Lobs toast over anything. Hits a patch, but misses fast wasps. Electric.',
    85,
    { range: 6.5, damage: 6, reload: 150, fear: 0.6, turn: 0.06, speed: 6.5, splash: 1.4, watts: 3 },
    [
      { name: 'Thick sliced', text: 'Hits a bigger patch.', price: 55, to: { splash: 1.8 } },
      {
        name: 'Four-slice',
        text: 'Four small landings in a line.',
        price: 110,
        to: { pellets: 4, splash: 1.3, damage: 5 },
      },
      { name: 'Crumpet', text: 'The landing burns for a while.', price: 110, to: { burns: 210 } },
    ],
  ),
  kettle: item(
    'Kettle',
    'Boils, then lets out steam. It hides the cake, and wasps lose their way in it. Electric.',
    55,
    { range: 2.6, reload: 300, windup: 150, steam: 0.09, watts: 3 },
    [
      { name: 'Quick boil', text: 'Boils faster.', price: 40, to: { reload: 190 } },
      {
        name: 'Whistling kettle',
        text: 'Startles wasps away each time it boils.',
        price: 85,
        to: { push: 9, range: 4 },
      },
      { name: 'Tea urn', text: 'A longer, wider cloud.', price: 85, to: { windup: 290, steam: 0.16, range: 3.6 } },
    ],
  ),
  microwave: item(
    'Microwave',
    'Heats every wasp in front of it until they pop. Point it well: it recharges slowly. Electric.',
    110,
    { range: 5, damage: 0.085, reload: 540, windup: 170, fear: 0.35, spread: 0.45, turn: 0.05, watts: 4 },
    [
      { name: 'More watts', text: 'Recharges faster.', price: 70, to: { reload: 360 } },
      {
        name: 'Turntable',
        text: 'Turns slowly all the way round, and heats for longer.',
        price: 130,
        to: { sweep: 0.013, windup: 420 },
      },
      { name: 'Defrost', text: 'Weaker, but never stops.', price: 130, to: { reload: 0, damage: 0.045 } },
    ],
  ),
  zapper: item(
    'Bug zapper',
    'Hurts everything near it a little. Wasps soon learn to keep away. Electric.',
    60,
    { range: 2.4, damage: 1, reload: 32, fear: 0.5, watts: 2 },
    [
      { name: 'New tubes', text: 'Hurts more.', price: 45, to: { damage: 1.7 } },
      { name: 'Blue light', text: 'Pretty. They hardly learn to avoid it.', price: 85, to: { fear: 0.06 } },
      {
        name: 'Arc',
        text: 'Jumps far, to two wasps at a time. Uses more power.',
        price: 85,
        to: { damage: 3, range: 4.4, bounce: 1, watts: 4 },
      },
    ],
  ),
  pin: item(
    'Rolling pin launcher',
    'Flattens a whole line of wasps, then takes an age to reload.',
    170,
    { range: 9, damage: 18, reload: 400, fear: 0.9, turn: 0.04, speed: 9, splash: 0.9 },
    [
      { name: 'Stronger spring', text: 'Reloads faster.', price: 90, to: { reload: 290 } },
      {
        name: 'Marble pin',
        text: 'Heavier, and goes through walls.',
        price: 170,
        to: { through: true, damage: 34, range: 16 },
      },
      { name: 'Boomerang', text: 'Comes back along the same line.', price: 170, to: { back: true } },
    ],
  ),
};

/** Things that aim, and can be told whom to aim at. */
export const isGun = (kind: ItemKind | undefined): boolean =>
  kind === 'icing' || kind === 'shotgun' || kind === 'spud' || kind === 'toaster' || kind === 'pin';
/** Things the player points. */
export const isPointed = (kind: ItemKind | undefined): boolean => kind === 'fan' || kind === 'microwave';
export const isElectric = (kind: ItemKind | undefined): boolean => kind !== undefined && ITEMS[kind].watts > 0;

/** Too much power for this long trips the breaker, and it takes this long to come back once reset. */
export const FUSE = { warn: 180, reset: 150 } as const;

export const JAR = { reach: 0.55, smell: 0.9 } as const;

export interface WaspStats {
  readonly health: number;
  /** Cells a second. */
  readonly speed: number;
  readonly pay: number;
  /** Taken off every hit, though a fifth always gets through. */
  readonly hide: number;
  /** How hard it is to push about. Steam does not fool the heaviest. */
  readonly weight: number;
  /** Takes no notice of candles, fans or ordinary danger. */
  readonly bold: boolean;
}

export const WASPS: Readonly<Record<WaspKind, WaspStats>> = {
  worker: { health: 8, speed: 1.75, pay: 5, hide: 0, weight: 1, bold: false },
  scout: { health: 6, speed: 2.9, pay: 6, hide: 0, weight: 1, bold: false },
  drunk: { health: 11, speed: 1.5, pay: 6, hide: 0, weight: 1.2, bold: false },
  hornet: { health: 42, speed: 1.25, pay: 16, hide: 0.7, weight: 3, bold: true },
  queen: { health: 520, speed: 0.95, pay: 100, hide: 1, weight: 30, bold: true },
};
/** A slice is heavy. */
export const LADEN = 0.72;
/** How fast a wet wasp flies. */
export const WET = 0.5;
/** How likely a worker is to fall for jam. */
export const SWEET_TOOTH = 0.6;
