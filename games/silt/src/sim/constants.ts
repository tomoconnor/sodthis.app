/** Sand cells along each side of one board cell. */
export const GRAINS_PER_CELL = 18;

/** Drag positions are integers in units of 1/UNITS_PER_CELL of a board cell. */
export const UNITS_PER_CELL = 1024;

export const TICKS_PER_SECOND = 120;

/** Each tick, a drainable grain leaves with probability 1 / 2^DRAIN_SHIFT. */
export const DRAIN_SHIFT = 2;

/** A blocked drag may shift sideways by up to this much to line up with a gap. */
export const ALIGN_ASSIST = Math.floor(UNITS_PER_CELL * 0.45);

/** Sand byte 0 is empty; byte n is COLORS[n - 1]. */
export const COLORS = ['clay', 'ochre', 'moss', 'slate', 'plum', 'chalk'] as const;
export type ColorName = (typeof COLORS)[number];
