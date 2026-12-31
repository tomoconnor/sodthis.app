/** The numbers. Money is whole dollars; days and tiles are whole too. */

export const WIDE = 30;
export const START_TALL = 30;
export const MAX_TALL = 120;

export const T = { grass: 0, soil: 1, crop: 2, road: 3, well: 4, pipe: 5, silo: 6, house: 7, hedge: 8 } as const;

export const CROPS = ['wheat', 'corn', 'berries', 'apples'] as const;
export type Crop = (typeof CROPS)[number];

export interface CropStats {
  readonly name: string;
  readonly seed: number;
  /** Days from seed to ripe. */
  readonly days: number;
  readonly gives: number;
  /** What it gives if it was wet on every day it grew. */
  readonly wetGives: number;
  /** Dollars each, when the market is neither high nor low. */
  readonly price: number;
  /** Only grows on wet days. */
  readonly thirsty: boolean;
  /** Days to fruit again after a harvest. 0 means it must be sown again. */
  readonly again: number;
}

export const CROP: Record<Crop, CropStats> = {
  wheat: { name: 'Wheat', seed: 5, days: 2, gives: 1, wetGives: 2, price: 15, thirsty: false, again: 0 },
  corn: { name: 'Corn', seed: 10, days: 3, gives: 3, wetGives: 4, price: 13, thirsty: false, again: 0 },
  berries: { name: 'Berries', seed: 18, days: 5, gives: 3, wetGives: 5, price: 21, thirsty: false, again: 0 },
  apples: { name: 'Apples', seed: 60, days: 7, gives: 5, wetGives: 5, price: 30, thirsty: true, again: 4 },
};

export const BUILDS = ['road', 'silo', 'well', 'pipe', 'hedge'] as const;
export type Build = (typeof BUILDS)[number];
export const BUILD: Record<Build, { readonly name: string; readonly price: number; readonly about: string }> = {
  road: { name: 'Road', price: 10, about: 'You can work near a road.' },
  silo: { name: 'Silo', price: 50, about: 'Holds your harvest. Must touch a road.' },
  well: { name: 'Well', price: 100, about: 'Waters 2 tiles all round, every day.' },
  pipe: { name: 'Pipe', price: 5, about: 'Carries water from a well. Waters 2 tiles all round.' },
  hedge: { name: 'Hedge', price: 20, about: 'Shelters crops 2 tiles all round from storms and frost.' },
};

export const UPGRADES = ['corn', 'berries', 'apples', 'almanac', 'boots', 'silos', 'hand', 'compost'] as const;
export type Upgrade = (typeof UPGRADES)[number];
export interface UpgradeStats {
  readonly name: string;
  readonly about: string;
  /** Ideas for each level in turn. */
  readonly prices: readonly number[];
}
export const UPGRADE: Record<Upgrade, UpgradeStats> = {
  corn: { name: 'Corn', about: 'Three days to grow, three cobs each.', prices: [15] },
  berries: { name: 'Berries', about: 'Slow, but worth a lot. More if watered.', prices: [60] },
  apples: { name: 'Apple trees', about: 'Only grow when wet, then fruit again and again.', prices: [150] },
  almanac: { name: 'Almanac', about: 'See one more day of weather and prices.', prices: [20, 50, 110] },
  boots: { name: 'Better boots', about: 'Work one tile further from a road.', prices: [30, 70, 140, 260] },
  silos: { name: 'Taller silos', about: 'Every silo holds 15 more.', prices: [35, 80, 170, 320] },
  hand: { name: 'Farmhand', about: 'Picks and replants for $2 a job, 12 jobs a day.', prices: [80, 160, 280, 420] },
  compost: { name: 'Good compost', about: 'Everything grows one day faster.', prices: [240] },
};

export interface HouseStats {
  readonly name: string;
  readonly price: number;
  /** What moving in brings, in words. */
  readonly about: string;
  /** Jobs a day by hand. */
  readonly jobs: number;
  /** Farmhands it has beds for. */
  readonly beds: number;
  /** How much better than usual the shops pay. */
  readonly fame: number;
}
/** The farmhouse. It is the way through the game, so each step must be worth having by itself. */
export const HOUSES: readonly HouseStats[] = [
  { name: 'Shack', price: 0, about: 'It has a roof.', jobs: 48, beds: 0, fame: 1 },
  { name: 'Cottage', price: 350, about: '12 more jobs a day, and a bed for a farmhand.', jobs: 60, beds: 1, fame: 1 },
  { name: 'Farmhouse', price: 1500, about: '12 more jobs a day, and 2 more beds.', jobs: 72, beds: 3, fame: 1 },
  {
    name: 'Big house',
    price: 4000,
    about: '12 more jobs a day, and shops pay 10% more.',
    jobs: 84,
    beds: 4,
    fame: 1.1,
  },
  { name: 'The big one', price: 9000, about: 'A whole new yard.', jobs: 84, beds: 4, fame: 1.1 },
];
/** Reaching this house ends the first phase. */
export const YARD = 4;

export const WEATHERS = ['clear', 'rain', 'drought', 'storm', 'frost'] as const;
export type Weather = (typeof WEATHERS)[number];

export const START_MONEY = 200;
export const START_SEEDS = 20;
export const JOBS = 48;
/** A day is this long. A farmhand does one job an hour. */
export const HOURS = 12;
export const WAGE = 2;
export const REACH = 5;
export const WATER = 2;
/** How far a hedge shelters. */
export const SHELTER = 2;
export const SILO = 30;
export const SILO_MORE = 15;
/** Dollars of sales for one idea. */
export const PER_IDEA = 10;
/** Nothing worse than rain until this day. */
export const GENTLE_DAYS = 8;

export const PRICE_LOW = 0.45;
export const PRICE_HIGH = 1.6;
/** How far one sale pushes its price down, before it recovers. */
export const GLUT = 0.003;
export const RECOVER = 0.16;

/** Chances each day, once the gentle days are over. The rest are clear. */
export const CHANCE = { frost: 0.012, storm: 0.05, drought: 0.13, rain: 0.2 } as const;
/** A storm flattens one patch, and one more for each of this many crops. */
export const STORM_EACH = 80;

/** Gran's rescue: enough for a road, a silo and some wheat. */
export const GRAN_MONEY = 60;
export const GRAN_SEEDS = 5;
