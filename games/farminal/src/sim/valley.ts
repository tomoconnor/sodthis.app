import { CROPS, type Crop } from './data';

/** The third phase: land to buy, and drones to work it. */

export const NATURES = ['plain', 'rich', 'river', 'calm'] as const;
export type Nature = (typeof NATURES)[number];
export const NATURE: Record<Nature, { readonly name: string; readonly about: string; readonly dearer: number }> = {
  plain: { name: 'Meadow', about: 'Ordinary land.', dearer: 1 },
  rich: { name: 'Rich soil', about: 'Every harvest here gives 1 more.', dearer: 1.3 },
  river: { name: 'Riverside', about: 'Always wet, even in a drought. No pipes needed.', dearer: 1.4 },
  calm: { name: 'Sheltered', about: 'Storms and frost never reach it.', dearer: 1.15 },
};
/** What each plot is like, left to right and top to bottom. The river runs down the left. */
export const LIE: readonly Nature[] = [
  ...(['river', 'plain', 'calm', 'rich'] as const),
  ...(['river', 'plain', 'plain', 'calm'] as const),
  ...(['river', 'plain', 'plain', 'plain'] as const),
  ...(['rich', 'calm', 'rich', 'plain'] as const),
];
/** What the next plot costs, before what it is like, by how many have been bought. */
export const LAND_PRICES = [
  5000, 8000, 13000, 20000, 30000, 42000, 58000, 78000, 100000, 125000, 155000, 190000,
] as const;

/** What drones may grow on a plot. `best` is whatever pays most on the day. */
export const PLANS = ['none', ...CROPS, 'best'] as const;
export type Plan = (typeof PLANS)[number];
export const isCrop = (plan: Plan): plan is Crop => CROPS.includes(plan as Crop);

export const DUTIES = ['field', 'seeds', 'ideas'] as const;
export type Duty = (typeof DUTIES)[number];
export const DRONE_PRICE = 1200;
/** Each one bought makes the next this much dearer. */
export const DRONE_MORE = 450;
export const DRONES_MOST = 60;
/** Jobs a day for one in the fields, before faster rotors. It needs no road. */
export const DRONE_JOBS = 30;
/** Dollars of seed a day. */
export const DRONE_SEEDS = 650;
export const DRONE_IDEAS = 80;
/** Drones stop buying seed when money gets this low. */
export const DRONE_KEEP = 200;
/** Seed in store never goes above this many days' worth. */
export const SEED_DAYS = 3;

/** A depot holds as much as this many silos. */
export const DEPOT_SILOS = 12;
