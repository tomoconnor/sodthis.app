import type { ItemKind, Placed, Sim, Wasp, WaspKind } from '../src/sim';
import { place } from './helpers';

/** Puts something down and upgrades it, whatever it costs. */
export const fit = (sim: Sim, item: ItemKind, spot: number, tier: 0 | 1 | 2 | 3 = 0): Placed => {
  sim.crumbs = 10_000;
  sim.step([place(item, spot)]);
  if (tier > 0) sim.step([{ do: 'upgrade', spot, to: 1 }]);
  if (tier > 1) sim.step([{ do: 'upgrade', spot, to: tier as 2 | 3 }]);
  return sim.placed.get(spot)!;
};
/** A wasp that will not fall for jam, with whatever health a test needs. */
export const wasp = (sim: Sim, x: number, y: number, health = 1000, kind: WaspKind = 'worker'): Wasp =>
  Object.assign(sim.addWasp(kind, { x, y }), { health, sweet: false });
/** Keeps a wasp where it is. */
export const pin = (w: Wasp): Wasp => {
  const { x, y } = w;
  Object.defineProperty(w, 'x', { get: () => x, set: () => undefined });
  Object.defineProperty(w, 'y', { get: () => y, set: () => undefined });
  return w;
};
