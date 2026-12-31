/** One unit is one cell. One cell is one gem wide. */
export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

/** Stick input runs from -STICK_MAX to STICK_MAX on each axis. */
export const STICK_MAX = 64;

/** Most gems one cell can hold. Far above any natural heap: it only bites when a space is truly full. */
export const CELL_CAP = 60;

// Dozer shape, measured from the middle of the hull.
export const HULL_HALF = 3.5;
export const HULL_BACK = 4;
/** Middle of the hull to the middle of the blade's face. */
export const BLADE_REACH = 5;
/** Thicker than a cell's diagonal, so no cell centre can pass through it in half-cell steps. */
export const BLADE_THICK = 1.6;
/** How far the blade's ends curl forward. */
export const BLADE_CURL = 1;
export const WING_THICK = 1.2;
/** How far the blade's end pieces reach ahead of it, without side plates. */
export const WING_BASE = 2.4;

/** Chance that a gem at the trailing edge of the heap is dragged round when the dozer turns, rather than left behind. */
export const TURN_GRIP = 0.97;

// Handling.
export const TURN_RATE = 4.2; // radians per second
export const TURN_ACCEL = 38;
export const TURN_GAIN = 9;
export const DRIVE_ACCEL = 85; // cells per second, per second
export const BRAKE_ACCEL = 110;
export const REVERSE_SPEED = 0.4; // share of top speed
/** Share of top speed kept while pointing at right angles to the stick, so that turns are arcs and not pivots. */
export const TURN_DRIVE = 0.3;
/** Share of speed lost when pushing everything the engine can manage. */
export const LOAD_DRAG = 0.25;
export const LOAD_TURN_DRAG = 0.15;

/** Most any part of the dozer may move before gems are swept again. */
export const SUBSTEP = 0.5;

// Magnet.
/** How far ahead of the blade's ends the magnet works. */
export const MAGNET_AHEAD = 9;
/** Only thin scatterings of gems are light enough to draw in: heaps stay put. */
export const MAGNET_DEPTH = 4;
/** Ticks between pulls of one cell. */
export const MAGNET_TICKS = 2;

// Buying.
export const PARK_SPEED = 2;
export const PARK_TICKS = 12;
export const PAY_TICKS = 78;

/** Rounds of pile collapse in each tick. */
export const TOPPLE_PASSES = 2;
/** How many gems one cell can shed in one round. */
export const TOPPLE_MAX = 3;
/** Depth of the pit as seen by the pile beside it. */
export const PIT_DEPTH = 8;
