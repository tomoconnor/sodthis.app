import { describe, expect, it } from 'vitest';
import slice from '../src/content/data/slice.json';
import { loadLevel } from '../src/content/loader';
import { Sim } from '../src/sim';
import { GEMS, room } from './helpers';

// biome-ignore lint/suspicious/noExplicitAny: the tests break the data in every way they can
type Data = Record<string, any>;
const changed =
  (change: (d: Data) => void): (() => unknown) =>
  () => {
    const d = structuredClone(slice) as Data;
    change(d);
    return loadLevel(d);
  };

describe('loader', () => {
  it('accepts the shipped level, and its heaps are worth what the loader needs', () => {
    const level = loadLevel(slice);
    expect(level.pads.length).toBe(2);
    const sim = new Sim(level);
    expect(sim.started[0]).toBeGreaterThan(5000);
    expect(sim.money).toBe(0); // No heap may slide into the pit by itself.
  });

  it.each<[string, (d: Data) => void, string]>([
    [
      'a field it does not know',
      (d) => {
        d.gems[0].colr = 1;
      },
      'level.gems[0].colr',
    ],
    [
      'a missing stat',
      (d) => {
        delete d.dozer.power;
      },
      'level.dozer.power',
    ],
    [
      'a price that is not whole',
      (d) => {
        d.pads[0].price = 9.5;
      },
      'level.pads[0].price',
    ],
    [
      'a free pad',
      (d) => {
        d.pads[0].price = 0;
      },
      'level.pads[0].price',
    ],
    [
      'an unknown gem',
      (d) => {
        d.heaps[0].gem = 'ruby';
      },
      'level.heaps[0].gem',
    ],
    [
      'an unknown gate',
      (d) => {
        d.pads[1].buy.gate = 'x';
      },
      'level.pads[1].buy.gate',
    ],
    [
      'a pad that sells two things',
      (d) => {
        d.pads[0].buy.gate = 'north';
      },
      'level.pads[0].buy',
    ],
    [
      'a gate nobody sells',
      (d) => {
        d.pads.pop();
      },
      'exactly one pad',
    ],
    [
      'a repeated id',
      (d) => {
        d.pads[1].id = d.pads[0].id;
      },
      'used twice',
    ],
    [
      'a ragged map',
      (d) => {
        d.map[4] += '#';
      },
      'level.map[4]',
    ],
    [
      'a gap in the outer wall',
      (d) => {
        d.map[0] = d.map[0].replace('#', '.');
      },
      'level.map[0]',
    ],
    [
      'a pit in a wall',
      (d) => {
        d.pits[0].x = 0;
      },
      'level.pits[0]',
    ],
    [
      'no pit',
      (d) => {
        d.pits = [];
      },
      'level.pits',
    ],
    [
      'a start in a tight spot',
      (d) => {
        d.start = { x: 6, z: 74 };
      },
      'level.start',
    ],
    [
      'a blade too wide for the gate',
      (d) => {
        d.gates[0].w = 26;
        d.map = d.map.map((r: string, i: number) =>
          i > 18 && i < 24 ? `${'#'.repeat(11)}${'.'.repeat(8)}${'#'.repeat(11)}` : r,
        );
        d.gates[0].x = 22;
        d.gates[0].w = 16;
      },
      'cannot get through',
    ],
    [
      'a notch no dozer fits near',
      (d) => {
        d.map[31] = `#${'.'.repeat(4)}${d.map[31].slice(5)}`;
        d.map[31] = d.map[31].slice(0, 5).replace('....', '.###') + d.map[31].slice(5);
      },
      'level.map',
    ],
    [
      'prices the gems cannot cover',
      (d) => {
        d.pads[1].price = 6000;
      },
      'gems within reach',
    ],
    [
      'upgrades that would use up the money for the gate',
      (d) => {
        d.pads[0].price = 5000;
      },
      'gems within reach',
    ],
  ])('rejects %s', (_, change, message) => {
    expect(changed(change)).toThrow(message);
  });

  it('counts only gems in areas that can already be reached', () => {
    // Plenty of value on the map, but nearly all of it is behind the gate being sold.
    expect(
      changed((d) => {
        d.heaps = [
          { ...d.heaps[0], height: 1 },
          { ...d.heaps[3], height: 20 },
        ];
      }),
    ).toThrow('with 0 gates open');
  });

  it('needs a shape of its own for each gem type', () => {
    expect(() => loadLevel(room(40, 40, { gems: [GEMS[0], { ...GEMS[1], shape: 'nugget' }] }))).toThrow('already used');
  });
});
