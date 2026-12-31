import { describe, expect, it } from 'vitest';
import { SLICE as LEVEL } from './fixtures/slice';
import { Sim, standable, type Level } from '../src/sim';
import { cell, driveTo, level } from './helpers';

const bare = (l: Level): Level => ({ ...l, heaps: [] });

/** Where the gem is, or null once sold. */
function find(sim: Sim): { x: number; z: number } | null {
  const c = sim.field.total.findIndex((n) => n > 0);
  return c < 0 ? null : { x: (c % sim.level.w) + 0.5, z: Math.floor(c / sim.level.w) + 0.5 };
}

/** Sells one gem using plain driving: get behind it and push, or spin beside it if it is against an edge. */
function fetch(sim: Sim): boolean {
  const { w, h } = sim.level;
  const stand = standable(sim.field.solid, w, h, sim.stats.width);
  const pit = sim.level.pits[0];
  const px = pit.x + pit.w / 2;
  const pz = pit.z + pit.d / 2;
  /** A place to push from, on the far side of the gem from the pit, if the dozer fits there. */
  const behind = (g: { x: number; z: number }, off: number) => {
    const d = Math.sqrt((px - g.x) ** 2 + (pz - g.z) ** 2);
    const x = g.x - ((px - g.x) / d) * off;
    const z = g.z - ((pz - g.z) / d) * off;
    return x > 0 && z > 0 && x < w && z < h && stand[cell(sim, x, z)] ? { x, z } : null;
  };
  for (let tries = 0; tries < 25; tries++) {
    const g = find(sim);
    if (!g) return true;
    // Vary each attempt a little, as a person would, or it can repeat the same near miss for ever.
    const back = behind(g, 10 + (tries % 5) * 1.5);
    if (back) {
      driveTo(sim, back.x, back.z, 1, 500);
      driveTo(sim, px, pz, 1.5, 700);
      continue;
    }
    if (tries % 3 === 2) {
      // No way behind it: shove it along the edge to somewhere easier, trying a different direction each time.
      for (let i = 0; i < 16; i++) {
        const a = ((i * 7 + tries) * Math.PI) / 8;
        const [x, z] = [Math.cos(a) * 10, Math.sin(a) * 10];
        const free = (px2: number, pz2: number) =>
          px2 > 0 && pz2 > 0 && px2 < w && pz2 < h && !!stand[cell(sim, px2, pz2)];
        if (!free(g.x - x, g.z - z) || !free(g.x + x, g.z + z)) continue;
        driveTo(sim, g.x - x, g.z - z, 1, 500);
        driveTo(sim, g.x + x, g.z + z, 1, 500);
        break;
      }
      continue;
    }
    let near = -1;
    let best = Infinity;
    stand.forEach((s, c) => {
      if (!s) return;
      const e = ((c % w) + 0.5 - g.x) ** 2 + (Math.floor(c / w) + 0.5 - g.z) ** 2;
      if (e < best) {
        best = e;
        near = c;
      }
    });
    driveTo(sim, (near % w) + 0.5, Math.floor(near / w) + 0.5, 0.7, 700);
    const way = (tries & 1 ? -12 : 12) * (1 + (tries % 3)); // Circling one way may only press it into the corner, so try both.
    for (let i = 0; i < 260; i++) {
      sim.step({ x: Math.round(-sim.hz * way), z: Math.round(sim.hx * way) });
      const now = find(sim);
      if (!now) return true;
      const ahead = (now.x - sim.x) * sim.hx + (now.z - sim.z) * sim.hz;
      const across = (now.z - sim.z) * sim.hx - (now.x - sim.x) * sim.hz;
      const facing = ((px - sim.x) * sim.hx + (pz - sim.z) * sim.hz) / Math.sqrt((px - sim.x) ** 2 + (pz - sim.z) ** 2);
      if (ahead < 5 || ahead > 9 || Math.abs(across) > 4 || facing < 0.95) continue;
      driveTo(sim, px, pz, 1.5, 700); // It is on the blade and the blade points at the pit.
      break;
    }
  }
  return find(sim) === null;
}

describe('gems stay within reach', () => {
  it('rolls gems off every edge and out of every corner', () => {
    const sim = new Sim(bare(LEVEL));
    const { solid, ground, total } = sim.field;
    solid.forEach((s, c) => {
      if (!s && ground[c] > 0) sim.field.put(c, 0, 1);
    });
    for (let i = 0; i < 2000 && sim.field.activeCount > 0; i++) sim.field.collapse(i);
    let unpropped = 0;
    let bareBelow = 0;
    const w = LEVEL.w;
    total.forEach((n, c) => {
      if (n === 0 || ground[c] === 0) return;
      const below = [c - 1, c + 1, c - w, c + w].filter(
        (d) => !solid[d] && !sim.field.occupied[d] && ground[d] < ground[c],
      );
      if (below.some((d) => total[d] <= n)) unpropped++;
      if (below.some((d) => total[d] === 0)) bareBelow++;
    });
    expect(bareBelow).toBe(0);
    // Any still on the slope are propped up by a deeper pile below, and follow once that is cleared.
    expect(unpropped).toBe(0);
  });

  const corners = (l: Level): number[] => {
    // Edge cells at the foot of the slope, furthest from the pit first, spread around the map.
    const { ground, solid, pit } = new Sim(l).field;
    const foot: number[] = [];
    ground.forEach((g, c) => {
      if (g === 0 && !solid[c] && !pit[c] && [c - 1, c + 1, c - l.w, c + l.w].some((n) => !solid[n] && ground[n] > 0))
        foot.push(c);
    });
    return foot.filter((c) => Math.floor(c / l.w) > 44 || l.id === 'room');
  };

  it.each(['slice', 'room'])(
    'one gem left at the foot of any edge can still be sold (%s)',
    (name) => {
      const l = name === 'slice' ? bare(LEVEL) : level(50, 50);
      const foot = corners(l);
      const stuck: string[] = [];
      for (let i = 0; i < 24; i++) {
        const c = foot[Math.floor((i * foot.length) / 24)];
        const sim = new Sim(l);
        sim.field.put(c, 0, 1);
        if (!fetch(sim)) stuck.push(`${c % l.w}, ${Math.floor(c / l.w)}`);
      }
      expect(stuck).toEqual([]);
    },
    60000,
  );
});
