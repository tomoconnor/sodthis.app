import { describe, expect, it } from 'vitest';
import { loadLevel, LevelError } from '../src/levels/loader';
import { WATER_PER_BRICK } from '../src/sim';

const good = () => ({
  id: 'ok',
  name: 'Ok',
  seed: 1,
  balls: 10,
  volleys: 3,
  launcher: { x: 3 } as Record<string, unknown>,
  map: ['......', '#....#', '#AA###', '......', '......', '......'],
  legend: { '#': { kind: 'steel' }, A: { kind: 'door', hp: 50 } } as Record<string, Record<string, unknown>>,
  tanks: [{ x: 1, y: 1, w: 4, h: 1 }],
  fire: { x: 0, y: 4, w: 2, h: 1, need: 2.5, look: 'car' } as Record<string, unknown>,
  pickups: [] as unknown[],
});

describe('level loader', () => {
  it('reads a good level, joining door cells into one brick', () => {
    const level = loadLevel(good());
    expect(level).toMatchObject({ cols: 6, rows: 6, balls: 10, launcher: { x: 3, y: 5.5 } });
    expect(level.bricks.filter((b) => b.kind === 'door')).toEqual([
      { x: 1, y: 2, w: 2, h: 1, kind: 'door', hp: 50, blast: 0, pass: null, corner: null },
    ]);
    expect(level.fire.need).toBe(2.5 * WATER_PER_BRICK);
  });

  const bad: [string, (l: ReturnType<typeof good>) => void, RegExp][] = [
    ['ragged rows', (l) => (l.map[1] = '#...#'), /row 1 is 5 wide/],
    ['unknown map letters', (l) => (l.map[3] = '..?...'), /uses "\?" at column 2, row 3/],
    ['unused legend entries', (l) => (l.legend.Z = { kind: 'steel' }), /"Z" is not on the map/],
    ['missing hp', (l) => (l.legend.A = { kind: 'door' }), /hp must be/],
    ['hp on steel', (l) => (l.legend['#'] = { kind: 'steel', hp: 5 }), /unknown field "hp"/],
    ['split doors', (l) => (l.map[4] = '.....A'), /one solid rectangle/],
    ['leaky tank sides', (l) => (l.map[1] = '#.....'), /leaks at column 5, row 1/],
    ['leaky tank floors', (l) => (l.map[2] = '#AA#.#'), /leaks at column 4, row 2/],
    ['overlapping tanks', (l) => l.tanks.push({ x: 2, y: 1, w: 1, h: 1 }), /overlaps another tank/],
    ['a tank over a brick', (l) => (l.tanks[0].h = 2), /overlaps a brick/],
    ['no tank', (l) => (l.tanks.length = 0), /at least one tank/],
    ['a fire that needs too much', (l) => (l.fire.need = 4.5), /fire need/],
    ['a fire off the board', (l) => (l.fire.w = 9), /fire w/],
    ['a launcher in a brick', (l) => (l.launcher = { x: 4, y: 2.5 }), /launcher overlaps/],
    ['a pickup in a brick', (l) => l.pickups.push({ kind: 'split', x: 0, y: 1 }), /pickup 0 overlaps/],
    ['misspelt fields', (l) => Object.assign(l, { voleys: 3 }), /unknown field "voleys"/],
    ['too many balls', (l) => (l.balls = 1000), /balls must be/],
    ['a fractional seed', (l) => (l.seed = 1.5), /seed must be/],
  ];
  it.each(bad)('rejects %s', (_, spoil, message) => {
    const l = good();
    spoil(l);
    expect(() => loadLevel(l)).toThrow(LevelError);
    expect(() => loadLevel(l)).toThrow(message);
  });

  it('rejects things that are not levels', () => {
    for (const v of [null, 3, [], 'x', {}]) expect(() => loadLevel(v)).toThrow(LevelError);
  });
});
