import { describe, expect, it } from 'vitest';
import { SLICE as LEVEL } from './fixtures/slice';
import { inRect, PAY_TICKS, Sim, type Snapshot } from '../src/sim';
import { cell, DOWN, driveTo, ledger, level, misplaced, run, STILL, UP, wander } from './helpers';

const heap = { gem: 'a', x: 31, z: 18, radius: 14, height: 10 };
/** A room split by a locked gate, with a full heap behind it and one pad of each kind. */
const split = () => {
  const map = Array.from({ length: 92 }, (_, z) =>
    z === 0 || z === 91
      ? '#'.repeat(62)
      : z >= 38 && z < 41
        ? `#${'#'.repeat(17)}${'.'.repeat(26)}${'#'.repeat(17)}#`
        : `#${'.'.repeat(60)}#`,
  );
  return level(60, 90, {
    map,
    start: { x: 31, z: 75 },
    pits: [{ id: 'pit', x: 46, z: 76, w: 6, d: 6 }],
    heaps: [heap, { gem: 'b', x: 14, z: 62, radius: 10, height: 6 }, { gem: 'a', x: 31, z: 44, radius: 7, height: 5 }],
    gates: [{ id: 'g', opens: 'North', x: 18, z: 38, w: 26, d: 3 }],
    pads: [
      { id: 'gate', label: 'GATE', price: 500, buy: { gate: 'g' }, x: 26, z: 52, w: 10, d: 6 },
      { id: 'wide', label: 'WIDE', price: 200, buy: { dozer: { width: 13 } }, x: 26, z: 72, w: 10, d: 6 },
    ],
  });
};
const GATE = 0;
const WIDE = 1;

describe('payments', () => {
  it('drains money while parked, keeps a part payment, and finishes later', () => {
    const sim = new Sim(split());
    sim.field.money = 120;
    let last = 120;
    run(sim, STILL, 60, () => {
      expect(sim.money).toBeLessThanOrEqual(last);
      expect(sim.money + sim.paid[WIDE]).toBe(120);
      last = sim.money;
    });
    expect(sim.money).toBe(0);
    expect(sim.paid[WIDE]).toBe(120);
    expect(sim.owned[WIDE]).toBe(false);

    expect(driveTo(sim, 31, 62)).toBe(true);
    const cash = sim.money;
    run(sim, STILL, 60);
    expect(sim.paid[WIDE]).toBe(120);
    expect(sim.money).toBe(cash);

    expect(driveTo(sim, 31, 75, 0.8)).toBe(true);
    sim.field.money = 1000;
    run(sim, STILL, 120);
    expect(sim.owned[WIDE]).toBe(true);
    expect(sim.stats.width).toBe(13);
    expect(sim.money).toBe(1000 - 80);
  });

  it('takes the price exactly once, over about the same time whatever it is', () => {
    const sim = new Sim(split());
    sim.field.money = 5000;
    let ticks = 0;
    while (!sim.owned[WIDE] && ticks < 500) {
      sim.step(STILL);
      ticks++;
    }
    expect(ticks).toBeGreaterThan(PAY_TICKS * 0.7);
    expect(ticks).toBeLessThan(PAY_TICKS * 1.4);
    run(sim, STILL, 100);
    expect(sim.money).toBe(4800);
  });

  it('takes nothing for driving across', () => {
    const sim = new Sim(split());
    sim.field.money = 1000;
    sim.speed = sim.stats.speed;
    while (inRect(sim.level.pads[WIDE], sim.x, sim.z)) sim.step(UP);
    expect(sim.paid[WIDE]).toBe(0);
  });
});

describe('gates', () => {
  it('holds back the dozer and the gems until it is bought', () => {
    const sim = new Sim(split());
    const beyond = () => sim.field.total.subarray(0, 38 * sim.level.w).reduce((s, n) => s + n, 0);
    const before = beyond();
    run(sim, UP, 500);
    expect(sim.z).toBeGreaterThan(41 + 5);
    expect(beyond()).toBe(before);
    expect(misplaced(sim)).toBe(0);

    sim.field.money = 500;
    expect(driveTo(sim, 31, 55, 0.8)).toBe(true);
    run(sim, STILL, 120);
    expect(sim.owned[GATE]).toBe(true);
    run(sim, UP, 500);
    expect(sim.z).toBeLessThan(36);
    expect(ledger(sim)).toEqual(sim.started);
    expect(misplaced(sim)).toBe(0);
  });

  it('clears the slope in front of the gate once it opens', () => {
    const sim = new Sim(split());
    const c = cell(sim, 31, 42);
    expect(sim.field.ground[c]).toBeGreaterThan(0);
    sim.field.money = 500;
    driveTo(sim, 31, 55, 0.8);
    run(sim, STILL, 120);
    expect(sim.field.ground[c]).toBe(0);
  });
});

describe('determinism', () => {
  it('gives the same hash at every step for the same seed and inputs', () => {
    const a = new Sim(split());
    const b = new Sim(split());
    for (const input of wander(11, 1500)) {
      a.step(input);
      b.step(input);
      if (a.tick % 50 === 0) expect(a.hash()).toBe(b.hash());
    }
    expect(a.hash()).toBe(b.hash());
  });

  it('gives a different hash for a different seed or different inputs', () => {
    const play = (seed: number, path: number): string => {
      const sim = new Sim({ ...split(), seed });
      for (const input of wander(path, 600)) sim.step(input);
      return sim.hash();
    };
    const hash = play(1, 1);
    expect(play(2, 1)).not.toBe(hash);
    expect(play(1, 2)).not.toBe(hash);
  });
});

describe('save and load', () => {
  const played = (ticks: number): Sim => {
    const sim = new Sim(split());
    sim.field.money = 600;
    run(sim, STILL, 100);
    for (const input of wander(5, ticks)) sim.step(input);
    return sim;
  };
  const copy = (s: Snapshot): Snapshot => JSON.parse(JSON.stringify(s)) as Snapshot;

  it.each([0, 137, 900])('carries on exactly as if never saved (after %i ticks)', (ticks) => {
    const a = played(ticks);
    expect(a.owned[WIDE]).toBe(true);
    const b = Sim.restore(split(), copy(a.snapshot()));
    expect(b.hash()).toBe(a.hash());
    for (const input of wander(6, 900)) {
      a.step(input);
      b.step(input);
    }
    expect(b.hash()).toBe(a.hash());
  });

  it('works in the middle of a payment and just after a gate opens', () => {
    const a = new Sim(split());
    a.field.money = 500;
    driveTo(a, 31, 55, 0.8);
    for (let i = 0; i < 130; i++) {
      a.step(STILL);
      if (i % 26 === 0) {
        const b = Sim.restore(split(), copy(a.snapshot()));
        const c = Sim.restore(split(), copy(a.snapshot()));
        run(b, DOWN, 40);
        run(c, DOWN, 40);
        expect(b.hash()).toBe(c.hash());
      }
    }
    expect(a.gateOpen[0]).toBe(true);
    const b = Sim.restore(split(), copy(a.snapshot()));
    run(a, UP, 200);
    run(b, UP, 200);
    expect(b.hash()).toBe(a.hash());
  });

  it('refuses a snapshot that is damaged, from another version or for another level', () => {
    const good = played(200).snapshot();
    const bad =
      (change: (s: { -readonly [K in keyof Snapshot]: Snapshot[K] }) => void): (() => Sim) =>
      () => {
        const s = copy(good);
        change(s);
        return Sim.restore(split(), s);
      };
    expect(() => Sim.restore(LEVEL, good)).toThrow('level');
    expect(
      bad((s) => {
        s.version = 99;
      }),
    ).toThrow('version');
    expect(
      bad((s) => {
        s.gems[0][1] += 1;
      }),
    ).toThrow('gem count');
    expect(
      bad((s) => {
        s.gems[0][0] = 0;
      }),
    ).toThrow('gems');
    expect(
      bad((s) => {
        s.gems.pop();
      }),
    ).toThrow('gem types');
    expect(
      bad((s) => {
        s.money = -5;
      }),
    ).toThrow('numbers');
    expect(
      bad((s) => {
        s.paid[0] = 1e9;
      }),
    ).toThrow('payments');
    expect(
      bad((s) => {
        s.dozer.x = Number.NaN;
      }),
    ).toThrow('dozer');
    expect(
      bad((s) => {
        s.dozer.hx = 3;
      }),
    ).toThrow('heading');
  });
});
