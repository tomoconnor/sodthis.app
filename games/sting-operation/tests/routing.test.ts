import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/content';
import { NO_WAY, Room, Sim, WALL } from '../src/sim';
import { level, place, quiet, until } from './helpers';

const LEVEL = LEVELS[1];

const doorway = (sim: Sim, way: readonly number[]): string => {
  const c = way.find((n) => Math.floor(sim.room.y(n)) === 5)!;
  return sim.room.x(c) < 6 ? 'left' : 'right';
};

describe('finding a way', () => {
  it('goes round walls, over furniture, and never cuts a corner', () => {
    const sim = new Sim(LEVEL);
    const { ways, home } = sim.forecast();
    for (const way of [...ways, home]) {
      expect(way.length).toBeGreaterThan(5);
      for (let i = 1; i < way.length; i++) expect(sim.room.direct(way[i - 1], way[i])).toBe(true);
    }
    const flow = new Int32Array(sim.room.cells);
    sim.room.flow(new Int32Array(sim.room.cells).fill(1), [sim.room.cell(LEVEL.cake.x, LEVEL.cake.y)], flow);
    for (let c = 0; c < sim.room.cells; c++) expect(flow[c] < NO_WAY).toBe(LEVEL.height[c] !== WALL);
  });

  it('leaves a way open however frightening everywhere is', () => {
    const sim = quiet();
    sim.danger.fill(1e9);
    for (let i = 0; i < 5; i++) sim.step([place('candle', i)]);
    sim.addWasp('worker', sim.level.nests[0]);
    const seen = until(sim, () => sim.count('stolen') === 1);
    expect(seen.some((h) => h.is === 'grabbed')).toBe(true);
  });

  it('turns away from danger, and back once it is forgotten', () => {
    const sim = quiet();
    // The nest and cake are a little nearer to the right-hand doorway.
    const usual = doorway(sim, sim.forecast().ways[0]);
    expect(usual).toBe('right');
    for (const y of [5, 6]) for (const x of [9, 10]) sim.danger[sim.room.cell(x, y)] = 2;
    expect(doorway(sim, sim.forecast().ways[0])).toBe('left');
    for (let t = 0; t < 60 * 150; t++) sim.step();
    expect(doorway(sim, sim.forecast().ways[0])).toBe('right');
  });

  it('is turned by a candle, and drawn by jam', () => {
    const sim = quiet();
    expect(doorway(sim, sim.forecast({ item: 'candle', spot: 1 }).ways[0])).toBe('left');
    expect(sim.placed.size).toBe(0);
    const near = (spot: number) => {
      const at = sim.level.spots[spot];
      return (way: readonly number[]) =>
        Math.min(...way.map((c) => Math.hypot(sim.room.x(c) - at.x, sim.room.y(c) - at.y)));
    };
    const before = near(4)(sim.forecast().ways[0]);
    expect(near(4)(sim.forecast({ item: 'jar', spot: 4 }).ways[0])).toBeLessThanOrEqual(before);
  });

  it('smells strongest at the cake, and of nothing through a wall cell', () => {
    const room = new Room(level());
    const smell = new Float64Array(room.cells);
    room.smell(true, [], smell);
    expect(smell[room.cell(7, 10)]).toBeGreaterThan(smell[room.cell(6, 2)]);
    expect(smell[0]).toBe(0);
    room.smell(false, [], smell);
    expect(Math.max(...smell)).toBe(0);
    room.smell(false, [{ is: 'jar', at: { x: 3, y: 8 }, range: 2.6, strength: 0 }], smell);
    expect(smell[room.cell(3, 8)]).toBeGreaterThan(0.5);
  });
});

describe('making up its mind', () => {
  it('does not dither when two ways swap places by a little', () => {
    const sim = quiet();
    for (let i = 0; i < 20; i++) sim.addWasp('worker', sim.level.nests[0]);
    const { room } = sim;
    const turns = new Map<number, number>();
    const side = new Map<number, number>();
    for (let t = 0; t < 60 * 5; t++) {
      // Every second, a different doorway is slightly worse.
      const bad = Math.floor(t / 60) % 2 ? 3 : 9;
      sim.danger.fill(0);
      sim.danger[room.cell(bad, 5)] = sim.danger[room.cell(bad + 1, 5)] = 0.4;
      // Something has to change for the swarm to think again.
      if (t % 60 === 0) sim.step([sim.placed.has(0) ? { do: 'empty', spot: 0 } : place('jar', 0)]);
      else sim.step();
      for (const w of sim.wasps) {
        if (w.doing !== 'in') continue;
        const now = Math.sign(w.path[w.path.length - 1] ? room.x(w.path.find((c) => room.y(c) === 5.5) ?? 0) - 6 : 0);
        if (side.has(w.id) && side.get(w.id) !== now && room.y(w.path[w.at]) < 5)
          turns.set(w.id, (turns.get(w.id) ?? 0) + 1);
        side.set(w.id, now);
      }
    }
    expect(Math.max(0, ...turns.values())).toBeLessThanOrEqual(1);
  });

  it('does change its mind when the way ahead turns deadly', () => {
    const sim = quiet();
    const w = sim.addWasp('worker', sim.level.nests[0]);
    const { room } = sim;
    const door = () => room.x(w.path.find((c) => room.y(c) === 5.5)!);
    const first = door() < 6;
    const x = first ? 3 : 9;
    // As wide a patch as a real death leaves.
    for (const y of [4, 5, 6]) for (const dx of [-1, 0, 1]) sim.danger[room.cell(x + dx, y)] = 3;
    // Danger is only noticed when the map is worked out again.
    sim.step([place('jar', 4)]);
    for (let t = 0; t < 100; t++) sim.step();
    expect(door() < 6).toBe(!first);
  });
});

it('every wasp always finishes, wherever it starts', () => {
  const sim = quiet({ crumbs: 0 });
  const real = new Sim({ ...LEVEL, waves: sim.level.waves });
  real.step([{ do: 'wave' }]);
  const { room } = real;
  for (let c = 0; c < room.cells; c++) {
    if (!room.open(c)) continue;
    // Corners of cells, right against the walls.
    for (const [dx, dy] of [
      [-0.49, -0.49],
      [0.49, -0.49],
      [-0.49, 0.49],
      [0.49, 0.49],
    ])
      real.addWasp(c % 5 === 0 ? 'scout' : 'worker', { x: room.x(c) + dx, y: room.y(c) + dy });
  }
  // The cake runs out long before they do, so this also covers going home hungry.
  for (let t = 0; t < 60 * 90 && real.wasps.length > 0; t++) {
    real.step();
    for (const w of real.wasps) if (!room.open(room.cell(w.x, w.y))) throw new Error(`wasp ${w.id} is in a wall`);
    if (real.phase === 'lost') break;
  }
  expect(real.phase).toBe('lost');
});
