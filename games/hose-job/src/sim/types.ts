export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Which way a ball may pass through a one-way brick. */
export type PassDir = 'up' | 'down' | 'left' | 'right';
/** The corner of its cell that a deflector fills. */
export type Corner = 'nw' | 'ne' | 'sw' | 'se';

export type BrickKind = 'brick' | 'door' | 'bomb' | 'steel' | 'oneway' | 'deflector';

export interface BrickDef extends Rect {
  readonly kind: BrickKind;
  /** 0 for kinds that never break. */
  readonly hp: number;
  /** Bombs only: damage dealt to each neighbour. */
  readonly blast: number;
  readonly pass: PassDir | null;
  readonly corner: Corner | null;
}

export type PickupKind = 'split' | 'pierce' | 'double';

export interface PickupDef {
  readonly kind: PickupKind;
  /** Centre. */
  readonly x: number;
  readonly y: number;
}

export interface FireDef extends Rect {
  /** Units of water that put it out. */
  readonly need: number;
  /** What is on fire. Only the renderer cares. */
  readonly look: string;
}

/** A validated level. Rects are in whole bricks; row 0 is the top. */
export interface LevelDef {
  readonly id: string;
  readonly name: string;
  readonly hint: string;
  readonly seed: number;
  readonly cols: number;
  readonly rows: number;
  readonly balls: number;
  readonly volleys: number;
  readonly launcher: { readonly x: number; readonly y: number };
  readonly bricks: readonly BrickDef[];
  readonly tanks: readonly Rect[];
  readonly fire: FireDef;
  readonly pickups: readonly PickupDef[];
}

export type Phase = 'aim' | 'volley' | 'won' | 'lost';

/** Told about things as they happen. Must not change the sim. */
export interface SimListener {
  hit?(brick: number, x: number, y: number): void;
  /** A bounce off something that never breaks. */
  clank?(): void;
  broke?(brick: number): void;
  pickup?(index: number): void;
}
