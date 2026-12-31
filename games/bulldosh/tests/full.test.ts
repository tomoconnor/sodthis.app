import { describe, expect, it } from 'vitest';
import { LEVEL } from '../src/content';
import { inRect, Sim, type Snapshot } from '../src/sim';
import { ledger, level, misplaced, run, STILL, UP, wander } from './helpers';

const pad = (id: string, buy: object, x: number, z: number, price = 100) => ({
  id,
  label: id,
  price,
  buy,
  x,
  z,
  w: 10,
  d: 7,
});

describe('buying a pit', () => {
  const shop = () =>
    level(60, 60, {
      start: { x: 31, z: 45 },
      pits: [
        { id: 'open', x: 48, z: 48, w: 6, d: 6 },
        { id: 'shut', closed: true, x: 26, z: 14, w: 12, d: 7 },
      ],
      heaps: [{ gem: 'a', x: 31, z: 18, radius: 12, height: 8 }],
      pads: [pad('pit', { pit: 'shut' }, 26, 42)],
    });

  it('sells what lies on the cover, and only then takes gems', () => {
    const sim = new Sim(shop());
    expect(sim.money).toBe(0);
    sim.field.money = 100;
    run(sim, STILL, 200);
    expect(sim.owned[0]).toBe(true);
    expect(sim.money).toBeGreaterThan(100);
    expect(ledger(sim)).toEqual(sim.started);
    expect(misplaced(sim)).toBe(0);
  });

  it('carries on the same from a save made after it opened', () => {
    const a = new Sim(shop());
    a.field.money = 100;
    run(a, STILL, 200);
    const b = Sim.restore(shop(), JSON.parse(JSON.stringify(a.snapshot())) as Snapshot);
    expect(b.hash()).toBe(a.hash());
    for (const input of wander(3, 600)) {
      a.step(input);
      b.step(input);
    }
    expect(b.hash()).toBe(a.hash());
  });
});

describe('magnet', () => {
  const scattered = (magnet: number): Sim => {
    const sim = new Sim(
      level(60, 90, {
        start: { x: 31, z: 80 },
        heaps: [],
        dozer: { width: 9, height: 4, power: 400, speed: 25, plates: 0, magnet },
      }),
    );
    for (let z = 20; z < 68; z += 2) for (const x of [20, 22, 24, 38, 40, 42]) sim.field.put(z * sim.level.w + x, 0, 1);
    return sim;
  };

  it('gathers loose gems the blade alone would miss, without losing any', () => {
    const [without, withIt] = [0, 8].map((magnet) => {
      const sim = scattered(magnet);
      const before = ledger(sim);
      run(sim, UP, 170);
      expect(ledger(sim)).toEqual(before);
      return sim.load;
    });
    expect(without).toBe(0);
    expect(withIt).toBeGreaterThan(40);
  });

  it('does nothing while the dozer stands still', () => {
    const sim = scattered(8);
    run(sim, STILL, 60);
    expect(sim.field.log.count).toBe(0);
  });
});

describe('the ending', () => {
  it('finishes when the last pad is bought, and play can go on', () => {
    const sim = new Sim(
      level(60, 60, {
        heaps: [{ gem: 'a', x: 16, z: 16, radius: 10, height: 6 }],
        start: { x: 31, z: 45 },
        pads: [pad('end', { finish: true }, 26, 42)],
      }),
    );
    sim.field.money = 100;
    expect(sim.finished).toBe(false);
    run(sim, STILL, 150);
    expect(sim.finished).toBe(true);
    expect(sim.boughtAt[0]).toBeGreaterThan(0);
    run(sim, UP, 60);
    expect(sim.z).toBeLessThan(40);
  });

  it('never makes the dozer worse, whatever order upgrades are bought in', () => {
    const upgrades = LEVEL.pads.flatMap((p, i) => (p.buy.kind === 'dozer' ? [i] : [])).reverse();
    const s = new Sim(LEVEL).snapshot() as { -readonly [K in keyof Snapshot]: Snapshot[K] };
    const paid = [...s.paid];
    const boughtAt = [...s.boughtAt];
    let last = new Sim(LEVEL).stats;
    for (const i of upgrades) {
      paid[i] = LEVEL.pads[i].price;
      boughtAt[i] = 1;
      const now = Sim.restore(LEVEL, { ...s, tick: 1, paid: [...paid], boughtAt: [...boughtAt] }).stats;
      for (const k of Object.keys(now) as (keyof typeof now)[]) expect(now[k]).toBeGreaterThanOrEqual(last[k]);
      last = now;
    }
  });
});

describe('the shipped game', () => {
  it('has five areas, five kinds of gem that get heavier and dearer, an ending, and no gems sold at the start', () => {
    expect(LEVEL.areas.length).toBe(5);
    expect(LEVEL.gems.length).toBe(5);
    for (let i = 1; i < 5; i++) {
      expect(LEVEL.gems[i].value).toBeGreaterThan(LEVEL.gems[i - 1].value);
      expect(LEVEL.gems[i].weight).toBeGreaterThan(LEVEL.gems[i - 1].weight);
    }
    expect(LEVEL.pads.filter((p) => p.buy.kind === 'finish').length).toBe(1);
    const sim = new Sim(LEVEL);
    run(sim, STILL, 300);
    expect(sim.money).toBe(0);
  });

  it('has a pit ready to use in every area', () => {
    for (const a of LEVEL.areas)
      expect(
        LEVEL.pits.some((p) => !p.closed && inRect(a, p.x, p.z)),
        a.name,
      ).toBe(true);
  });

  it('rejects a closed pit that nobody sells, and an open one that somebody does', () => {
    const pits = [{ id: 'p', x: 40, z: 40, w: 6, d: 6 }];
    const heaps = [{ gem: 'a', x: 20, z: 20, radius: 12, height: 9 }];
    expect(() => level(60, 60, { pits: [...pits, { id: 'q', closed: true, x: 10, z: 40, w: 6, d: 6 }] })).toThrow(
      'exactly one pad',
    );
    expect(() => level(60, 60, { pits, heaps, pads: [pad('x', { pit: 'p' }, 24, 46, 10)] })).toThrow('by none');
  });
});
