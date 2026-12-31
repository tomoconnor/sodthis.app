/** Axis-aligned rectangle; x, y is the corner nearest the cannon's left. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HedgeDef extends Rect {
  /** Health of each 0.5 x 0.5 cell. */
  health: number;
}

/** A banner across the field at height y, spanning x to x + w. */
export interface GateDef {
  x: number;
  y: number;
  w: number;
  multiplier: number;
}

export interface Level {
  id: string;
  name: string;
  /** Shown before the first shot. Must not say which way to go: working that out is the game. */
  intro?: string;
  /** How to win. Shown only after a loss. */
  hint: string;
  seed: number;
  field: { width: number; length: number };
  cannon: { fireRate: number; startX: number };
  player: { health: number };
  horde: { size: number; speed: number; frontY: number };
  rails: Rect[];
  hedges: HedgeDef[];
  gates: GateDef[];
}
