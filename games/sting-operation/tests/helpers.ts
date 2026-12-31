import { loadLevel } from '../src/content/loader';
import { type Command, type Happening, type ItemKind, ITEMS, type Level, Sim } from '../src/sim';

/** A small walled room with a wall across it and two equal doorways, the cake below and one nest above. */
export const RAW = {
  id: 'test',
  name: 'Test',
  story: 'A test.',
  seed: 1,
  map: [
    '#############',
    '#...........#',
    '#...........#',
    '#...........#',
    '#...........#',
    '##..#####..##',
    '#...........#',
    '#...........#',
    '#...........#',
    '#.....ww....#',
    '#.....ww....#',
    '#...........#',
    '#############',
  ],
  cake: [6, 9],
  nests: [[6, 1]],
  spots: [
    [2, 3],
    [9, 3],
    [2, 7],
    [9, 7],
    [5, 7],
  ],
  items: Object.keys(ITEMS),
  crumbs: 1000,
  bonus: 10,
  waves: [[{ wasp: 'worker', nest: 0, count: 5, after: 1, every: 30 }]],
};

export const level = (over: object = {}): Level => loadLevel({ ...RAW, ...over });
/** No wave arrives, but time passes: tests add their own wasps. */
export const quiet = (over: object = {}): Sim => {
  const sim = new Sim(
    level({ waves: [[{ wasp: 'worker', nest: 0, count: 1, after: 10_000_000, every: 1 }]], ...over }),
  );
  sim.step([{ do: 'wave' }]);
  return sim;
};
export const place = (item: ItemKind, spot: number): Command => ({ do: 'place', item, spot });

/** Steps until something is true, and returns everything that happened. */
export function until(sim: Sim, done: () => boolean, most = 60 * 60): Happening[] {
  const all: Happening[] = [];
  for (let i = 0; i < most; i++) {
    if (done()) return all;
    sim.step();
    all.push(...sim.happened);
  }
  throw new Error(`Not done after ${most} ticks`);
}
