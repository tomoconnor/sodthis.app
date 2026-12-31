import { describe, expect, it } from 'vitest';
import { applyMove, GRAINS_PER_CELL as G, reachable, Sim } from '../src/sim';
import { parseLevel } from '../src/levels/loader';
import mixed from './fixtures/mixed.json';
import { CELL, census, count, makeSim } from './helpers';

/** One clay tray, 3 cells wide, with a 1x1 clay block and a 1x1 ochre block below. */
const twoColor = (sand: { color: string; x: number; y: number; w: number; h: number }[]) =>
  makeSim({
    cols: 3,
    rows: 5,
    trays: [{ x: 0, y: 0, w: 3, h: 2, sand }],
    blocks: [
      { color: 'clay', x: 0, y: 4, w: 1, h: 1 },
      { color: 'ochre', x: 2, y: 4, w: 1, h: 1 },
    ],
  });

describe('falling sand', () => {
  it('moves each grain at most one row per tick, straight down when it can', () => {
    const sim = twoColor([
      { color: 'clay', x: 1, y: 0, w: 1 / G, h: 1 / G },
      { color: 'ochre', x: 2, y: 0, w: 1 / G, h: 1 / G },
    ]);
    const w = 3 * G;
    for (let t = 1; t <= 5; t++) {
      sim.step();
      expect(sim.sand[0].indexOf(1)).toBe(t * w + G);
      expect(sim.sand[0].indexOf(2)).toBe(t * w + 2 * G);
    }
  });

  it('comes to rest with no grain able to move, on a solid floor', () => {
    const sim = twoColor([
      { color: 'clay', x: 1, y: 0, w: 1, h: 1.5 },
      { color: 'ochre', x: 0, y: 0, w: 0.5, h: 0.5 },
    ]);
    const before = census(sim);
    expect(sim.isSettled()).toBe(false);
    expect(sim.settle()).toBe(true);
    expect(census(sim)).toEqual(before);
    const sand = sim.sand[0];
    const w = 3 * G;
    for (let p = 0; p < sand.length - w; p++) {
      if (!sand[p]) continue;
      expect(sand[p + w]).not.toBe(0);
      if (p % w > 0) expect(sand[p + w - 1]).not.toBe(0);
      if (p % w < w - 1) expect(sand[p + w + 1]).not.toBe(0);
    }
  });

  it('does not drift to one side', () => {
    let lean = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const sim = makeSim({
        cols: 5,
        rows: 4,
        seed,
        trays: [{ x: 0, y: 0, w: 5, h: 3, sand: [{ color: 'clay', x: 2, y: 0, w: 1, h: 3 }] }],
        blocks: [{ color: 'clay', x: 0, y: 3, w: 1, h: 1 }],
      });
      // Hold the only block so that nothing drains.
      sim.grab(0);
      sim.settle();
      const w = 5 * G;
      sim.sand[0].forEach((g, p) => {
        if (g) lean += (p % w) - (w - 1) / 2;
      });
    }
    // Mean sideways offset per grain, in grains.
    expect(Math.abs(lean / (40 * 3 * CELL))).toBeLessThan(0.25);
  });

  it('is frozen once settled, so idle time cannot change anything', () => {
    const sim = twoColor([
      { color: 'clay', x: 0, y: 1, w: 1.5, h: 1 },
      { color: 'ochre', x: 1.5, y: 1, w: 1.5, h: 1 },
    ]);
    sim.settle();
    const hash = sim.hash();
    for (let i = 0; i < 500; i++) expect(sim.step()).toBe(false);
    expect(sim.hash()).toBe(hash);
  });
});

describe('draining', () => {
  const halves = [
    { color: 'clay', x: 0, y: 1, w: 1.5, h: 1 },
    { color: 'ochre', x: 1.5, y: 1, w: 1.5, h: 1 },
  ];

  it('only happens directly below the tray', () => {
    const sim = twoColor(halves);
    applyMove(sim, { block: 0, x: 0, y: 3 });
    sim.settle();
    expect(sim.fill[0]).toBe(0);
    applyMove(sim, { block: 0, x: 0, y: 2 });
    sim.settle();
    expect(sim.fill[0]).toBeGreaterThan(0);
  });

  it('leaves other colours in place, and they block the flow', () => {
    const sim = twoColor([
      { color: 'ochre', x: 0, y: 1.5, w: 3, h: 0.5 },
      { color: 'clay', x: 0, y: 1, w: 3, h: 0.5 },
    ]);
    const sand = sim.sand[0].slice();
    applyMove(sim, { block: 0, x: 1, y: 2 });
    expect(sim.isSettled()).toBe(true);
    sim.settle();
    expect(sim.fill[0]).toBe(0);
    expect(sim.sand[0]).toEqual(sand);
  });

  it('only opens the floor across the block', () => {
    const sim = twoColor([
      { color: 'clay', x: 0, y: 2 - 1 / G, w: 2, h: 1 / G },
      { color: 'ochre', x: 2, y: 2 - 1 / G, w: 1, h: 1 / G },
    ]);
    applyMove(sim, { block: 0, x: 1, y: 2 });
    sim.settle();
    const row = Array.from(sim.sand[0].slice(-3 * G));
    expect(row).toEqual([...Array(G).fill(1), ...Array(G).fill(0), ...Array(G).fill(2)]);
  });

  it('works through a partial overlap with the tray', () => {
    const sim = makeSim({
      cols: 3,
      rows: 4,
      trays: [{ x: 0, y: 0, w: 2, h: 1, sand: [{ color: 'clay', x: 0, y: 0, w: 2, h: 1 }] }],
      blocks: [{ color: 'clay', x: 1, y: 3, w: 2, h: 1 }],
    });
    applyMove(sim, { block: 0, x: 1, y: 1 });
    sim.settle();
    expect(sim.fill[0]).toBeGreaterThan(CELL / 2);
    expect(
      sim.sand[0]
        .slice(-2 * G)
        .subarray(G)
        .every((g) => g === 0),
    ).toBe(true);
    expect(sim.sand[0][sim.sand[0].length - 2 * G]).toBe(1);
  });

  it('stops while the block is held, and resumes with the fill it had', () => {
    const sim = twoColor(halves);
    applyMove(sim, { block: 0, x: 0, y: 2 });
    for (let i = 0; i < 20; i++) sim.step();
    const fill = sim.fill[0];
    expect(fill).toBeGreaterThan(0);
    sim.grab(0);
    for (let i = 0; i < 200; i++) sim.step();
    expect(sim.fill[0]).toBe(fill);
    sim.dragTo(0, 3 * 1024);
    sim.release();
    sim.settle();
    expect(sim.fill[0]).toBe(fill);
    applyMove(sim, { block: 0, x: 0, y: 2 });
    sim.settle();
    expect(sim.fill[0]).toBeGreaterThan(fill);
  });

  it('empties a layer cleanly under a full-width block, stranding nothing', () => {
    const sim = makeSim({
      cols: 2,
      rows: 5,
      trays: [
        {
          x: 0,
          y: 0,
          w: 2,
          h: 2,
          sand: [
            { color: 'ochre', x: 0, y: 0, w: 2, h: 1 },
            { color: 'clay', x: 0, y: 1, w: 2, h: 1 },
          ],
        },
      ],
      blocks: [
        { color: 'clay', x: 0, y: 2, w: 2, h: 1 },
        { color: 'ochre', x: 0, y: 4, w: 2, h: 1 },
      ],
    });
    sim.settle();
    expect(sim.alive[0]).toBe(0);
    applyMove(sim, { block: 1, x: 0, y: 2 });
    sim.settle();
    expect(sim.isWon()).toBe(true);
  });

  it('pops at exactly full, frees the cells and leaves the rest of the sand', () => {
    const sim = makeSim({
      cols: 2,
      rows: 3,
      trays: [{ x: 0, y: 0, w: 2, h: 1, sand: [{ color: 'clay', x: 0, y: 0, w: 2, h: 1 }] }],
      blocks: [
        { color: 'clay', x: 0, y: 1, w: 2, h: 1 },
        { color: 'clay', x: 0, y: 2, w: 2, h: 1 },
      ],
    });
    const pops: number[] = [];
    sim.settle(undefined, { onPop: (b) => pops.push(b) });
    expect(pops).toEqual([0]);
    expect(sim.popped[1]).toBe(CELL);
    expect(count(sim, 1)).toBe(CELL);
    expect(sim.isFree(0, 1, 2, 1, -1)).toBe(true);
    expect(sim.isWon()).toBe(false);
    applyMove(sim, { block: 1, x: 0, y: 1 });
    sim.settle();
    expect(sim.isWon()).toBe(true);
    expect(count(sim, 1)).toBe(0);
  });
});

/** A repeatable stream of drags, including releases while sand is still moving. */
function playRandomly(sim: Sim, seed: number, moves: number, check?: () => void): void {
  let r = seed;
  const next = (n: number): number => (r = (Math.imul(r, 1103515245) + 12345) >>> 0) % n;
  for (let i = 0; i < moves && !sim.isWon(); i++) {
    const living = [...sim.alive.keys()].filter((b) => sim.alive[b]);
    const options = reachable(sim, living[next(living.length)]);
    if (options.length) applyMove(sim, options[next(options.length)]);
    for (let t = next(120); t >= 0; t--) {
      sim.step();
      check?.();
    }
  }
}

describe('invariants on a real level', () => {
  const level = parseLevel(mixed);

  it('conserves every colour on every tick, including across pops', () => {
    for (const seed of [1, 2, 3]) {
      const sim = new Sim(level);
      const start = census(sim);
      playRandomly(sim, seed, 60, () => {
        const now = census(sim);
        if (now.some((n, c) => n !== start[c])) expect(now).toEqual(start);
      });
      expect(census(sim)).toEqual(start);
      level.blocks.forEach((b, i) => expect(sim.fill[i]).toBeLessThanOrEqual(b.capacity));
      expect(sim.sand[0].length).toBe(level.trays[0].sand.length);
    }
  });

  it('gives the same hash at every tick for the same seed and timed inputs', () => {
    const run = (levelSeed: number): string[] => {
      const sim = new Sim({ ...level, seed: levelSeed });
      const hashes: string[] = [];
      playRandomly(sim, 99, 40, () => hashes.push(sim.hash()));
      return hashes;
    };
    expect(run(level.seed)).toEqual(run(level.seed));
    expect(run(level.seed).at(-1)).not.toBe(run(level.seed + 1).at(-1));
  });
});
