/** Sand cells along each side of one board cell. */
export const GRAINS_PER_CELL = 18;

/** Drag positions are integers in units of 1/UNITS_PER_CELL of a board cell. */
export const UNITS_PER_CELL = 1024;

export const TICKS_PER_SECOND = 120;

/**
 * Every drainable grain in the bottom row leaves together, once per this many
 * ticks. Draining columns at random instead leaves a ragged edge, and the next
 * colour drops into it and strands strays even under a full-width block.
 */
export const DRAIN_INTERVAL = 4;

/** With the sweep rule on, a colour's last block calls in strays once this little of it is left to fill. */
export const STRAY_FRACTION = 0.05;

/** Each tick, a stray leaves with probability 1 / 2^SWEEP_SHIFT. */
export const SWEEP_SHIFT = 4;

/** A blocked drag may shift sideways by up to this much to line up with a gap. */
export const ALIGN_ASSIST = Math.floor(UNITS_PER_CELL * 0.45);

/** Sand byte 0 is empty; byte n is COLORS[n - 1]. */
export const COLORS = ['clay', 'ochre', 'moss', 'slate', 'plum', 'chalk'] as const;
export type ColorName = (typeof COLORS)[number];
