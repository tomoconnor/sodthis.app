export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const SLICES = 8;

/** How high each cell stands. A shot is stopped by anything higher than whatever fired it; only walls stop wasps. */
export const FLOOR = 0;
export const WORKTOP = 1;
export const TALL = 2;
export const WALL = 3;

export type ItemKind =
  | 'icing'
  | 'newspaper'
  | 'jar'
  | 'candle'
  | 'shotgun'
  | 'spray'
  | 'fan'
  | 'spud'
  | 'toaster'
  | 'kettle'
  | 'microwave'
  | 'zapper'
  | 'pin';
export type WaspKind = 'worker' | 'scout' | 'drunk' | 'hornet' | 'queen';
export type Aim = 'nearest' | 'strongest' | 'carrier';

/** Eight ways to face, a quarter turn every two, starting upwards and going clockwise. */
const D = Math.sqrt(0.5);
export const WAYS: readonly Point[] = [
  { x: 0, y: -1 },
  { x: D, y: -D },
  { x: 1, y: 0 },
  { x: D, y: D },
  { x: 0, y: 1 },
  { x: -D, y: D },
  { x: -1, y: 0 },
  { x: -D, y: -D },
];

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Group {
  readonly wasp: WaspKind;
  readonly nest: number;
  readonly count: number;
  /** Ticks from the start of the wave to the first, and between one and the next. */
  readonly after: number;
  readonly every: number;
}

export interface Level {
  readonly id: string;
  readonly name: string;
  /** One line, said before it starts. */
  readonly story: string;
  /** A new rule to explain. */
  readonly tip: string;
  readonly w: number;
  readonly h: number;
  readonly height: Uint8Array;
  /** The middle of the cake, which covers 2 by 2 cells. */
  readonly cake: Point;
  /** The middle of a cell. */
  readonly nests: readonly Point[];
  /** The middle of each 2 by 2 place where something can stand. */
  readonly spots: readonly Point[];
  readonly items: readonly ItemKind[];
  readonly crumbs: number;
  /** Paid for surviving each wave. */
  readonly bonus: number;
  /** How much electricity the bakery can stand, or 0 if there is no limit. */
  readonly power: number;
  /** What a kill pays, as a percentage of the usual. */
  readonly pay: number;
  /** How likely a wasp is to dodge a shot where it is most afraid, in percent. */
  readonly nerves: number;
  readonly waves: readonly (readonly Group[])[];
  readonly seed: number;
}

/** Everything a player can do. A list of these with their ticks is a complete recording of a game. */
export type Command =
  | { readonly do: 'place'; readonly item: ItemKind; readonly spot: number }
  | { readonly do: 'move'; readonly from: number; readonly spot: number }
  | { readonly do: 'sell'; readonly spot: number }
  /** The basic upgrade is 1; the finals are 2 and 3. */
  | { readonly do: 'upgrade'; readonly spot: number; readonly to: 1 | 2 | 3 }
  | { readonly do: 'aim'; readonly spot: number; readonly aim: Aim }
  /** Points a fan or microwave in one of WAYS. */
  | { readonly do: 'turn'; readonly spot: number; readonly way: number }
  | { readonly do: 'switch'; readonly spot: number }
  | { readonly do: 'fuse' }
  | { readonly do: 'empty'; readonly spot: number }
  | { readonly do: 'rescue'; readonly slice: number }
  | { readonly do: 'wave' };

export type Phase = 'build' | 'wave' | 'won' | 'lost';

/** Things worth seeing or hearing. The sim never reads them back. */
export type Happening =
  | {
      readonly is: 'swing' | 'hit' | 'dodged' | 'placed' | 'emptied' | 'upgraded';
      readonly x: number;
      readonly y: number;
    }
  | { readonly is: 'shot'; readonly item: ItemKind; readonly x: number; readonly y: number }
  | { readonly is: 'spray'; readonly x: number; readonly y: number; readonly from: number; readonly reach: number }
  | {
      readonly is: 'death';
      readonly x: number;
      readonly y: number;
      readonly wasp: WaspKind;
      readonly pay: number;
      readonly trapped: boolean;
    }
  | { readonly is: 'grabbed' | 'dropped' | 'stolen' | 'rescued'; readonly x: number; readonly y: number }
  | { readonly is: 'told'; readonly x: number; readonly y: number; readonly places: number }
  /** A pop is a death by microwave. A burst is something landing. */
  | { readonly is: 'ping' | 'whistle' | 'boil' | 'pop'; readonly x: number; readonly y: number }
  | { readonly is: 'burst'; readonly x: number; readonly y: number; readonly reach: number }
  | { readonly is: 'zap'; readonly x: number; readonly y: number; readonly from: number }
  /** `strain` is the warning before the power goes. */
  | { readonly is: 'strain' | 'tripped' | 'fused' | 'powered' }
  | { readonly is: 'cleared' | 'won' | 'lost' };
