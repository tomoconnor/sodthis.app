/** The numbers. Money is whole dollars; days and tiles are whole too. */

/** The whole valley, in tiles. The farm starts as the middle of it and is sold the rest in square plots. */
export const WIDE = 60;
export const TALL = 60;
export const PLOT = 15;
export const PLOTS = 16;
/** Plots owned from the start. */
export const HOME = [5, 6, 9, 10] as const;

export const T = {
  grass: 0,
  soil: 1,
  crop: 2,
  road: 3,
  well: 4,
  pipe: 5,
  silo: 6,
  house: 7,
  // 8 was a hedge, which now grows on the lines between tiles.
  factory: 9,
  paddock: 10,
  /** Not yours yet. */
  wild: 11,
  depot: 12,
} as const;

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

export const BUILDS = ['road', 'silo', 'well', 'pipe', 'hedge', 'factory', 'paddock', 'depot'] as const;
export type Build = (typeof BUILDS)[number];
export const BUILD: Record<Build, { readonly name: string; readonly price: number; readonly about: string }> = {
  road: { name: 'Road', price: 10, about: 'You can work near a road.' },
  silo: { name: 'Silo', price: 50, about: 'Holds your harvest. Must touch a road.' },
  well: { name: 'Well', price: 100, about: 'Waters 2 tiles all round, every day.' },
  pipe: { name: 'Pipe', price: 5, about: 'Carries water from a well to 2 tiles all round. Can go under roads.' },
  hedge: {
    name: 'Hedge',
    price: 5,
    about: 'Grows between tiles. Shelters crops up to 3 tiles away from storms and frost.',
  },
  factory: { name: 'Factory', price: 700, about: 'Turns what you grow into something dearer. Must touch a road.' },
  paddock: { name: 'Paddock', price: 150, about: 'Room for one kind of animal. Must touch a road.' },
  depot: { name: 'Depot', price: 2500, about: 'Holds as much as 12 silos. Must touch a road.' },
};

export const UPGRADES = [
  'corn',
  'berries',
  'apples',
  'almanac',
  'boots',
  'silos',
  'hand',
  'compost',
  'sheep',
  'cows',
  'pigs',
  'baking',
  'knitting',
  'pizza',
  'machines',
  'tractor',
  'foreman',
  // Saves store levels in this order, so new ones go at the end.
  'dragTill',
  'dragWater',
  'spray',
  'rotors',
  'export',
  'agent',
  'broker',
  'soil',
] as const;
export type Upgrade = (typeof UPGRADES)[number];
export interface UpgradeStats {
  readonly name: string;
  readonly about: string;
  /** Ideas for each level in turn. */
  readonly prices: readonly number[];
  /** Not mentioned until the second phase. */
  readonly yard?: boolean;
  /** Not mentioned until the third. */
  readonly valley?: boolean;
}
export const UPGRADE: Record<Upgrade, UpgradeStats> = {
  corn: { name: 'Corn', about: 'Three days to grow, three cobs each.', prices: [15] },
  berries: { name: 'Berries', about: 'Slow, but worth a lot. More if watered.', prices: [60] },
  apples: { name: 'Apple trees', about: 'Only grow when wet, then fruit again and again.', prices: [150] },
  almanac: { name: 'Almanac', about: 'See one more day of weather and prices.', prices: [20, 50, 110] },
  boots: { name: 'Better boots', about: 'Work one tile further from a road.', prices: [30, 70, 140, 260] },
  silos: { name: 'Taller silos', about: 'Every silo holds 15 more.', prices: [35, 80, 170, 320] },
  hand: {
    name: 'Farmhand',
    about: 'Picks and replants for $2 a job, 12 jobs a day.',
    prices: [80, 160, 280, 420, 500, 600, 700, 800],
  },
  compost: { name: 'Good compost', about: 'Everything grows one day faster.', prices: [240] },
  sheep: { name: 'Sheep', about: 'Eat grass and give wool. Factories make it into cloth.', prices: [150], yard: true },
  cows: { name: 'Cows', about: 'Eat corn and give milk. Factories make it into cheese.', prices: [300], yard: true },
  pigs: { name: 'Pigs', about: 'Eat apples and dig up truffles, which are worth a lot.', prices: [900], yard: true },
  baking: { name: 'Baking', about: 'Factories can make cake from flour, eggs and jam.', prices: [350], yard: true },
  knitting: { name: 'Knitting', about: 'Factories can make jumpers from cloth.', prices: [700], yard: true },
  pizza: { name: 'Pizza', about: 'Factories can make it from flour, cheese and truffles.', prices: [1500], yard: true },
  machines: {
    name: 'Faster machines',
    about: 'Factories work a quarter faster.',
    prices: [300, 900, 2000],
    yard: true,
  },
  dragTill: { name: 'Drag to till', about: 'Drag a box to till everything in it.', prices: [10] },
  dragWater: { name: 'Drag to water', about: 'Drag a box to water everything in it.', prices: [20] },
  spray: {
    name: 'Sprinklers',
    about: 'Wells and pipes water 2 tiles further.',
    prices: [800, 2500, 6000],
    valley: true,
  },
  rotors: {
    name: 'Faster rotors',
    about: 'Drones in the fields do half as much again.',
    prices: [1200, 3500, 8000],
    valley: true,
  },
  export: {
    name: 'Export office',
    about: 'Selling a lot pushes prices down a fifth less.',
    prices: [1500, 4000, 9000],
    valley: true,
  },
  agent: { name: 'Agent', about: 'Takes any order you already have half of.', prices: [1000], valley: true },
  broker: { name: 'Broker', about: 'Drones can grow whatever pays best that day.', prices: [4000], valley: true },
  soil: { name: 'Soil science', about: 'Every harvest gives 1 more, everywhere.', prices: [6000], valley: true },
  tractor: { name: 'Tractors', about: 'Farmhands do two jobs an hour.', prices: [600], yard: true },
  foreman: { name: 'Foreman', about: 'Can choose what a factory makes, afresh each day.', prices: [400], yard: true },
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
  /** Orders it can take on at once. */
  readonly orders: number;
}
/** The farmhouse. It is the way through the game, so each step must be worth having by itself. */
export const HOUSES: readonly HouseStats[] = [
  { name: 'Shack', price: 0, about: 'It has a roof.', jobs: 48, beds: 0, fame: 1, orders: 0 },
  {
    name: 'Cottage',
    price: 350,
    about: '12 more jobs a day, and a bed for a farmhand.',
    jobs: 60,
    beds: 1,
    fame: 1,
    orders: 0,
  },
  {
    name: 'Farmhouse',
    price: 1500,
    about: '12 more jobs a day, and 2 more beds.',
    jobs: 72,
    beds: 3,
    fame: 1,
    orders: 0,
  },
  {
    name: 'Big house',
    price: 4000,
    about: '12 more jobs a day, and shops pay 10% more.',
    jobs: 84,
    beds: 4,
    fame: 1.1,
    orders: 0,
  },
  {
    name: 'Works',
    price: 9000,
    about: 'A yard, with room for new kinds of building.',
    jobs: 84,
    beds: 4,
    fame: 1.1,
    orders: 1,
  },
  {
    name: 'Office',
    price: 14000,
    about: '2 more beds, and 2 orders at a time.',
    jobs: 84,
    beds: 6,
    fame: 1.1,
    orders: 2,
  },
  {
    name: 'Head office',
    price: 24000,
    about: '2 more beds, 3 orders, and shops pay 10% more.',
    jobs: 84,
    beds: 8,
    fame: 1.2,
    orders: 3,
  },
  {
    name: 'Headquarters',
    price: 38000,
    about: 'The biggest building for miles. Drones, and land to send them to.',
    jobs: 84,
    beds: 8,
    fame: 1.2,
    orders: 3,
  },
  {
    name: 'Tower',
    price: 400000,
    about: 'From the top you can see everything you own.',
    jobs: 84,
    beds: 8,
    fame: 1.2,
    orders: 4,
  },
];
/** Reaching this house ends the first phase. */
export const YARD = 4;
/** And this one the second. */
export const LAND = 7;
/** And this one the third. It needs every plot. */
export const SKY = 8;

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
/** How far a hedge shelters, on both sides. */
export const SHELTER = 3;
export const SILO = 30;
export const SILO_MORE = 15;
/** Dollars of sales for one idea. */
export const PER_IDEA = 10;
/** Nothing worse than rain until this day. */
export const GENTLE_DAYS = 8;

export const PRICE_LOW = 0.45;
export const PRICE_HIGH = 1.6;
export const RECOVER = 0.16;

/** Chances each day, once the gentle days are over. The rest are clear. */
export const CHANCE = { frost: 0.012, storm: 0.05, drought: 0.13, rain: 0.2 } as const;
/** A storm flattens one patch, and one more for each of this many crops. */
export const STORM_EACH = 80;

/** Gran's rescue: enough for a road, a silo and some wheat. */
export const GRAN_MONEY = 60;
export const GRAN_SEEDS = 5;
