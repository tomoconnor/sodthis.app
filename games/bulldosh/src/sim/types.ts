export interface Rect {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
}

export interface DozerStats {
  /** Inside width of the blade. */
  readonly width: number;
  /** Blade height in gems: what it holds before spilling. */
  readonly height: number;
  /** Weight it can push before it bogs down and sheds. */
  readonly power: number;
  /** Top speed in cells per second. */
  readonly speed: number;
  /** How far side plates reach ahead of the blade. Zero for none. */
  readonly plates: number;
  /** How far beyond the ends of the blade loose gems are drawn into its path. Zero for no magnet. */
  readonly magnet: number;
}

export type Purchase =
  | { readonly kind: 'gate'; readonly gate: number }
  | { readonly kind: 'pit'; readonly pit: number }
  | { readonly kind: 'dozer'; readonly stats: Partial<DozerStats> }
  | { readonly kind: 'finish' };

export interface GemType {
  readonly id: string;
  readonly name: string;
  readonly value: number;
  readonly weight: number;
  readonly shape: string;
  readonly colour: string;
}

export interface Heap {
  readonly gem: number;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly height: number;
}

export interface Gate extends Rect {
  readonly id: string;
  readonly opens: string;
}

export interface Pit extends Rect {
  readonly id: string;
  /** Covered, and plain ground, until it is bought. */
  readonly closed: boolean;
}

/** A named part of the map. The rules ignore it: it sets the colours, and divides up the results. */
export interface Area extends Rect {
  readonly id: string;
  readonly name: string;
  readonly sand: string;
  readonly rock: string;
}

export interface Pad extends Rect {
  readonly id: string;
  readonly label: string;
  readonly price: number;
  readonly buy: Purchase;
}

export interface Level {
  readonly id: string;
  readonly name: string;
  readonly seed: number;
  readonly w: number;
  readonly h: number;
  /** 1 where there is a permanent wall. Gates are not included. */
  readonly walls: Uint8Array;
  readonly start: { readonly x: number; readonly z: number };
  readonly dozer: DozerStats;
  readonly gems: readonly GemType[];
  readonly heaps: readonly Heap[];
  readonly pits: readonly Pit[];
  readonly gates: readonly Gate[];
  readonly pads: readonly Pad[];
  readonly areas: readonly Area[];
}

/** Stick position in whole numbers, x to the right and z towards the camera. */
export interface Input {
  readonly x: number;
  readonly z: number;
}

export const inRect = (r: Rect, x: number, z: number): boolean =>
  x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d;
