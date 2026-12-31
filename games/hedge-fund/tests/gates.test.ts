import { describe, expect, it } from 'vitest';
import type { GateDef } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { expectBalanced, makeLevel } from './helpers';

const wide = (y: number, multiplier: number): GateDef => ({ x: 0, y, w: 10, multiplier });

/** Fire one soldier and run until every copy is past the gates; the horde is too far off to meet them. */
function oneShot(gates: GateDef[], agentCap: number, ticks = 290): Sim {
  const sim = new Sim(
    makeLevel({
      gates,
      cannon: { fireRate: 0.1, startX: 5 },
      field: { width: 10, length: 128 },
      horde: { size: 50, speed: 0.05, frontY: 120 },
    }),
    { agentCap },
  );
  for (let t = 0; t < ticks; t++) sim.step();
  expect(sim.ledger.fired).toBe(1);
  expect(sim.status).toBe('playing');
  return sim;
}

describe('gates', () => {
  it('turns one soldier into N', () => {
    const sim = oneShot([wide(8, 5)], 3000);
    expect(sim.blueTotal).toBe(5);
    expect(sim.blue.count).toBe(5);
  });

  it.each([3000, 500, 50, 10, 1])('multiplies three x99 gates to exactly 970,299 with a cap of %i', (cap) => {
    const sim = oneShot([wide(8, 99), wide(10, 99), wide(12, 99)], cap);
    expect(sim.blueTotal).toBe(970299);
    expect(sim.blue.count).toBeLessThanOrEqual(cap);
    expectBalanced(sim);
  });

  it('spawns agents below the cap and raises strength above it', () => {
    const roomy = oneShot([wide(8, 20)], 3000);
    expect(Math.max(...roomy.blue.strength.subarray(0, roomy.blue.count))).toBe(1);
    const tight = oneShot([wide(8, 20)], 5);
    expect(tight.blue.count).toBeLessThanOrEqual(5);
    expect(Math.max(...tight.blue.strength.subarray(0, tight.blue.count))).toBeGreaterThan(1);
    expect(tight.blueTotal).toBe(20);
  });

  it.each([3000, 3])('applies once per lineage when soldiers are sent back through, with a cap of %i', (cap) => {
    const sim = oneShot([wide(8, 5), wide(9, 2)], cap, 90);
    expect(sim.blueTotal).toBe(10);
    for (let i = 0; i < sim.blue.count; i++) {
      expect(sim.blue.gates[i]).toBe(0b11);
      sim.blue.y[i] = 5;
      sim.blue.phase[i] = 0;
    }
    for (let t = 0; t < 60; t++) sim.step();
    expect(Math.min(...sim.blue.y.subarray(0, sim.blue.count))).toBeGreaterThan(9);
    expect(sim.blueTotal).toBe(10);
  });

  it('catches soldiers moving many gates per tick', () => {
    const sim = new Sim(
      makeLevel({
        gates: [wide(8, 2), wide(9, 3), wide(10, 5)],
        cannon: { fireRate: 0.1, startX: 5 },
      }),
    );
    sim.step();
    // Step the mover directly: steering limits speed, but the sweep must not rely on that.
    const { blue } = sim;
    (sim as unknown as { move(c: typeof blue, i: number, dx: number, dy: number, b: boolean): number }).move(
      blue,
      0,
      0,
      20,
      true,
    );
    expect(blue.y[0]).toBeGreaterThan(20);
    expect(blue.strength[0]).toBeGreaterThan(0);
    // Copies made by one gate still have the later gates ahead of them.
    for (let t = 0; t < 60; t++) sim.step();
    expect(sim.blueTotal).toBe(30);
  });

  it('ignores soldiers passing beside the banner', () => {
    const sim = oneShot([{ x: 0, y: 8, w: 3, multiplier: 5 }], 3000);
    expect(sim.blueTotal).toBe(1);
  });

  it('keeps firing at the cap by fusing soldiers with the same history, losing none', () => {
    const sim = new Sim(
      makeLevel({
        gates: [wide(6, 99)],
        cannon: { fireRate: 10, startX: 5 },
        horde: { size: 1, speed: 0.05, frontY: 38 },
        // An unbreakable wall, so the crowd piles up.
        hedges: [{ x: 0, y: 30, w: 10, h: 1, health: 1e6 }],
      }),
      { agentCap: 60 },
    );
    for (let t = 0; t < 900; t++) {
      sim.step();
      expectBalanced(sim);
    }
    expect(sim.ledger.fired).toBeGreaterThan(290);
  });
});
