export const TICK_RATE = 60;

/** Lengths are in bricks, speeds in bricks per tick. */
export const BALL_RADIUS = 0.22;
export const BALL_SPEED = 0.4;
/** Ticks between balls of a volley. */
export const LAUNCH_INTERVAL = 3;
/** A ball still in play after this many ticks is spent. */
export const MAX_BALL_AGE = 25 * TICK_RATE;
/** Hard limit on balls in play, including split ones. */
export const MAX_BALLS = 512;
/** Contacts resolved per ball per tick before the rest of its move is dropped. */
export const MAX_BOUNCES = 32;
/** After a bounce, vertical speed is at least this fraction of the total. */
export const MIN_SLOPE = 0.08;

/** Aim is an integer from -AIM_MAX (left) to AIM_MAX (right); 0 is straight up. */
export const AIM_SCALE = 512;
/** Ten degrees above horizontal. */
export const AIM_MAX = 430;

/** Water cells along each side of a brick. */
export const SUB = 6;
/** Units of water in a full cell. */
export const FULL = 240;
export const WATER_PER_BRICK = SUB * SUB * FULL;

export const PICKUP_RADIUS = 0.35;
export const DEFAULT_BLAST = 20;
