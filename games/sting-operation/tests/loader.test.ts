import { expect, it } from 'vitest';
import { LEVELS } from '../src/content';
import { LevelError, loadLevel } from '../src/content/loader';
import { ITEMS } from '../src/sim';
import { RAW } from './helpers';

const map = (y: number, row: string) => ({ map: RAW.map.map((r, i) => (i === y ? row : r)) });

it('loads a good level', () => {
  expect(loadLevel(RAW).spots).toHaveLength(5);
});

it.each([
  ['nothing', null, /not an object/],
  ['ragged rows', map(3, '#..#'), /4 wide/],
  ['an unknown square', map(3, '#....?......#'), /unknown/],
  ['a hole in the wall', map(3, '............#'), /open at 0,3/],
  ['a nest cut off from the cake', map(5, '#############'), /cannot reach/],
  ['a spot half on a worktop', { spots: [[5, 9]] }, /level surface/],
  ['a spot on the cake', { spots: [[7, 9]] }, /overlaps|level/],
  [
    'overlapping spots',
    {
      spots: [
        [2, 3],
        [3, 3],
      ],
    },
    /overlaps/,
  ],
  ['a nest in a wall', { nests: [[0, 0]] }, /in a wall/],
  ['an unknown item', { items: ['flamethrower'] }, /no item/],
  ['an inherited name', { items: ['toString'] }, /no item/],
  ['an unknown wasp', { waves: [[{ wasp: 'bee', nest: 0, count: 1, after: 0, every: 1 }]] }, /unknown wasp/],
  ['a missing nest', { waves: [[{ wasp: 'worker', nest: 4, count: 1, after: 0, every: 1 }]] }, /nest 4/],
  ['no waves', { waves: [] }, /needs waves/],
  ['no story', { story: '' }, /needs a story/],
  ['a fraction', { crumbs: 1.5 }, /whole number/],
])('refuses %s', (_, over, message) => {
  const load = () => loadLevel(over === null ? null : { ...RAW, ...over });
  expect(load).toThrow(LevelError);
  expect(load).toThrow(message);
});

it('has 12 levels, each with something new to say and nothing new left out', () => {
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(12);
  expect(new Set(LEVELS.map((l) => l.story)).size).toBe(12);
  const sold = new Set(LEVELS.flatMap((l) => l.items));
  expect([...sold].sort()).toEqual(Object.keys(ITEMS).sort());
  // Nothing goes off sale once it has been on.
  LEVELS.slice(1).forEach((l, i) => {
    for (const k of LEVELS[i].items) expect(l.items, l.id).toContain(k);
  });
  expect(LEVELS[11].waves.at(-1)!.some((g) => g.wasp === 'queen')).toBe(true);
});
