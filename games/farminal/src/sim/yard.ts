import { CROP, CROPS, type Crop } from './data';

/** The second phase: animals, factories, and what they make. */

export const GOODS = [
  ...CROPS,
  'eggs',
  'wool',
  'milk',
  'truffles',
  'flour',
  'popcorn',
  'jam',
  'cider',
  'cloth',
  'cheese',
  'cake',
  'jumper',
  'pizza',
] as const;
export type Good = (typeof GOODS)[number];

export interface GoodStats {
  readonly name: string;
  readonly price: number;
  /** How far selling one pushes its price down, before it recovers. */
  readonly glut: number;
}
const crop = (c: Crop): GoodStats => ({ name: CROP[c].name, price: CROP[c].price, glut: 0.003 });
export const GOOD: Record<Good, GoodStats> = {
  wheat: crop('wheat'),
  corn: crop('corn'),
  berries: crop('berries'),
  apples: crop('apples'),
  eggs: { name: 'Eggs', price: 14, glut: 0.002 },
  wool: { name: 'Wool', price: 36, glut: 0.003 },
  milk: { name: 'Milk', price: 26, glut: 0.002 },
  truffles: { name: 'Truffles', price: 110, glut: 0.005 },
  flour: { name: 'Flour', price: 46, glut: 0.004 },
  popcorn: { name: 'Popcorn', price: 44, glut: 0.004 },
  jam: { name: 'Jam', price: 95, glut: 0.004 },
  cider: { name: 'Cider', price: 130, glut: 0.004 },
  cloth: { name: 'Cloth', price: 110, glut: 0.004 },
  cheese: { name: 'Cheese', price: 88, glut: 0.004 },
  cake: { name: 'Cake', price: 250, glut: 0.005 },
  jumper: { name: 'Jumpers', price: 300, glut: 0.005 },
  pizza: { name: 'Pizza', price: 340, glut: 0.005 },
};
export const goodAt = (g: Good): number => GOODS.indexOf(g);

export interface Recipe {
  readonly makes: Good;
  /** What one batch uses up. */
  readonly needs: readonly (readonly [Good, number])[];
}
/** A factory makes one batch an hour. */
export const RECIPES: readonly Recipe[] = [
  { makes: 'flour', needs: [['wheat', 2]] },
  { makes: 'popcorn', needs: [['corn', 2]] },
  { makes: 'jam', needs: [['berries', 3]] },
  { makes: 'cider', needs: [['apples', 3]] },
  { makes: 'cloth', needs: [['wool', 2]] },
  { makes: 'cheese', needs: [['milk', 2]] },
  {
    makes: 'cake',
    needs: [
      ['flour', 1],
      ['eggs', 2],
      ['jam', 1],
    ],
  },
  { makes: 'jumper', needs: [['cloth', 2]] },
  {
    makes: 'pizza',
    needs: [
      ['flour', 1],
      ['cheese', 1],
      ['truffles', 1],
    ],
  },
];

export const ANIMALS = ['hens', 'sheep', 'cows', 'pigs'] as const;
export type Animal = (typeof ANIMALS)[number];
export interface AnimalStats {
  readonly name: string;
  readonly one: string;
  readonly price: number;
  /** What each eats a day, or null if grass will do. */
  readonly eats: readonly [Good, number] | null;
  readonly gives: readonly [Good, number];
  /** How many fit in one paddock. */
  readonly fits: number;
}
export const ANIMAL: Record<Animal, AnimalStats> = {
  hens: { name: 'Hens', one: 'hen', price: 60, eats: ['wheat', 1], gives: ['eggs', 2], fits: 9 },
  sheep: { name: 'Sheep', one: 'sheep', price: 200, eats: null, gives: ['wool', 1], fits: 4 },
  cows: { name: 'Cows', one: 'cow', price: 320, eats: ['corn', 2], gives: ['milk', 3], fits: 4 },
  pigs: { name: 'Pigs', one: 'pig', price: 500, eats: ['apples', 1], gives: ['truffles', 1], fits: 4 },
};

/** Tiles across. */
export const SPAN = { factory: 2, paddock: 3, depot: 2 } as const;
export const isPlace = (build: string): build is keyof typeof SPAN => build in SPAN;
export interface Place {
  kind: keyof typeof SPAN;
  /** The top left tile. */
  at: number;
  /** A factory's recipe, as an index into RECIPES, or -1. */
  makes: number;
  /** Whether the foreman chooses the recipe each morning. */
  auto: boolean;
  /** A paddock's animals, as an index into ANIMALS, or -1. */
  animal: number;
  count: number;
}

/** Shops ask for things now and then, and pay over the odds. */
export interface Order {
  good: number;
  count: number;
  pays: number;
  /** The last day it is wanted. */
  until: number;
  taken: boolean;
}
export const OFFERS = 2;
export const ORDER_PAYS = 1.7;
