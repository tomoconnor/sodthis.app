import type { ItemKind, WaspKind } from './types';

export interface ItemStats {
  readonly name: string;
  readonly price: number;
  /** In cells, from the middle of the spot. */
  readonly range: number;
  /** How much a kill by this frightens the swarm. Guns are loudest. */
  readonly fear: number;
}

export const ITEMS: Readonly<Record<ItemKind, ItemStats>> = {
  icing: { name: 'Icing gun', price: 50, range: 3.8, fear: 0.55 },
  newspaper: { name: 'Newspaper', price: 40, range: 2.1, fear: 0.3 },
  jar: { name: 'Jam jar', price: 25, range: 2.6, fear: 0.1 },
  candle: { name: 'Candle', price: 20, range: 3.2, fear: 0 },
};

export const ICING = { damage: 1, reload: 17, speed: 13, turn: 0.13 } as const;
export const NEWSPAPER = { damage: 5, reload: 78, windup: 14, splash: 0.95, turn: 0.16 } as const;
/** `strength` is how much dearer a route is right beside the candle. */
export const CANDLE = { strength: 2.4 } as const;
export const JAR = { holds: 4, reach: 0.55, smell: 0.9 } as const;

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
/** How likely a worker is to fall for jam. */
export const SWEET_TOOTH = 0.6;
