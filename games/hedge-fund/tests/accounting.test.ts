import { describe, expect, it } from 'vitest';
import { SLICE } from './fixtures/slice';
import { Sim } from '../src/sim/sim';
import { expectBalanced, makeLevel } from './helpers';

describe('strength accounting', () => {
  it.each([3000, 137, 20])('balances on every tick of a full level with a cap of %i', (agentCap) => {
    const sim = new Sim(SLICE, { agentCap });
    expectBalanced(sim);
    while (sim.status === 'playing') {
      sim.aim(sim.tick < 240 ? 4 : 12);
      sim.step();
      expectBalanced(sim);
    }
    expect(sim.ledger.cancelled).toBeGreaterThan(0);
    expect(sim.ledger.gained).toBeGreaterThan(0);
  });

  it('charges the player exactly the strength that crosses the line', () => {
    const sim = new Sim(
      makeLevel({
        cannon: { fireRate: 0.1, startX: 1 },
        player: { health: 1000 },
        horde: { size: 205, speed: 3, frontY: 8 },
      }),
      { agentCap: 20 },
    );
    while (sim.status === 'playing') {
      sim.step();
      expectBalanced(sim);
      expect(sim.health).toBe(1000 - sim.ledger.breached);
    }
    expect(sim.status).toBe('won');
    expect(sim.ledger.breached + sim.ledger.cancelled).toBe(205);
    expect(sim.ledger.breached).toBeGreaterThan(150);
  });

  it('loses, with health at zero, when more get through than the player can take', () => {
    const sim = new Sim(
      makeLevel({
        cannon: { fireRate: 0.1, startX: 1 },
        player: { health: 30 },
        horde: { size: 200, speed: 3, frontY: 8 },
      }),
    );
    while (sim.status === 'playing') sim.step();
    expect(sim.status).toBe('lost');
    expect(sim.health).toBe(0);
    expectBalanced(sim);
  });

  it('cancels unequal agents one for one', () => {
    const sim = new Sim(
      makeLevel({ cannon: { fireRate: 0.1, startX: 1 }, horde: { size: 7, speed: 0.1, frontY: 30 } }),
      { agentCap: 1 },
    );
    expect(sim.red.strength[0]).toBe(7);
    sim.blue.spawn(sim.red.x[0], sim.red.y[0] - 0.3, 3);
    sim.ledger.fired += 3;
    sim.step();
    expect(sim.blue.count).toBe(0);
    expect(sim.red.strength[0]).toBe(4);
    expect(sim.ledger.cancelled).toBe(3);
    expectBalanced(sim);
  });

  it('brings on the whole horde when it does not fit on the field', () => {
    const sim = new Sim(
      makeLevel({
        cannon: { fireRate: 0.1, startX: 1 },
        player: { health: 1e6 },
        horde: { size: 1500, speed: 2, frontY: 36 },
      }),
    );
    expect(sim.reserve).toBeGreaterThan(0);
    expect(sim.redTotal).toBe(1500);
    while (sim.status === 'playing') {
      sim.step();
      expectBalanced(sim);
    }
    expect(sim.reserve).toBe(0);
    expect(sim.status).toBe('won');
  });
});
