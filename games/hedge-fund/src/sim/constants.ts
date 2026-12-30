export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
/** Side of a grid cell. Railings and hedges are aligned to it. */
export const CELL = 0.5;
/** Reds that get this low have reached the cannon. */
export const LINE_Y = 1.5;
export const MUZZLE_Y = 2.2;
export const CANNON_SPEED = 24;
export const CANNON_MARGIN = 0.75;

export const BLUE_SPEED = 4.5;
/** Clearance kept from the face of a solid cell. */
export const BODY = 0.15;
export const SEPARATION = 0.42;
/** Must not exceed CELL, so a 3x3 cell search finds every contact. */
export const CONTACT = 0.45;
/** Neighbours examined per agent; bounds the cost of very dense crowds. */
export const MAX_NEIGHBOURS = 14;
/** Hedge health removed per second by each soldier touching it. */
export const HACK_RATE = 2;

export const DEFAULT_AGENT_CAP = 3000;
/** Longest possible run. Bounds total shots, so totals can be proven safe. */
export const MAX_TICKS = 10 * 60 * TICK_RATE;
/** Ticks between refreshes of the hunt field while no hedge breaks. */
export const HUNT_REFRESH = 10;
export const MAX_GATES = 30;
