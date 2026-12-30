export interface TrayDef {
  /** Position and size in board cells. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Row-major grains, (w * GRAINS_PER_CELL) wide. 0 is empty. */
  readonly sand: Uint8Array;
}

export interface BlockDef {
  readonly color: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly capacity: number;
}

export const TIERS = ['easy', 'medium', 'hard', 'insane'] as const;
export type Tier = (typeof TIERS)[number];

export interface LevelDef {
  readonly id: string;
  readonly name: string;
  readonly tier: Tier;
  readonly seed: number;
  readonly cols: number;
  readonly rows: number;
  /** Row-major board cells; 1 is a wall. Tray cells are not marked here. */
  readonly walls: Uint8Array;
  readonly trays: readonly TrayDef[];
  readonly blocks: readonly BlockDef[];
}

/** Cosmetic notifications. Nothing a listener does can reach the sim. */
export interface SimListener {
  onDrain?(block: number, tray: number, grainX: number, color: number): void;
  /** A stray left from anywhere in a tray. `index` is its position in the tray's sand. */
  onSweep?(block: number, tray: number, index: number, color: number): void;
  onPop?(block: number): void;
}

/** A complete copy of the mutable state. */
export interface Snapshot {
  readonly tick: number;
  readonly rng: number;
  readonly settled: boolean;
  /** The sweep setting when this was taken, which `settled` depends on. */
  readonly sweep: boolean;
  readonly held: number;
  readonly heldX: number;
  readonly heldY: number;
  readonly blockX: Int32Array;
  readonly blockY: Int32Array;
  readonly fill: Int32Array;
  readonly alive: Uint8Array;
  readonly popped: Int32Array;
  readonly sand: readonly Uint8Array[];
}
