import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Saves } from '../src/save';
import { type Command, Farm, T } from '../src/sim';
import { fresh, play, STYLES } from '../tools/bot';

const memory = (start: Record<string, string> = {}) => {
  const items = { ...start };
  return { items, getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => void (items[k] = v) };
};
const KEY = 'sodthis:farminal:save';

describe.each(STYLES)('$name bot', (style) => {
  it('finishes the first phase', () => {
    for (const seed of [1, 2]) {
      const farm = fresh(seed);
      play(farm, style);
      expect(farm.phase, `seed ${seed}, day ${farm.day}`).toBe(2);
    }
  });
});

describe('the same seed and commands', () => {
  const log: Command[] = [];
  const first = fresh(7);
  play(first, STYLES[0], 25, log);

  it('give the same farm', () => {
    const again = fresh(7);
    for (const c of log) expect(again.run(c)).toBe(true);
    expect(again.hash()).toBe(first.hash());
  });

  it('give the same farm when saved and loaded half way', () => {
    let farm = fresh(7);
    log.forEach((c, i) => {
      if (i === log.length >> 1) farm = Farm.restore(JSON.parse(JSON.stringify(farm.snapshot())));
      farm.run(c);
    });
    expect(farm.hash()).toBe(first.hash());
  });

  it('give a farm that is known. If this changes, old saves play differently: do it on purpose', () => {
    expect([log.length, first.hash()]).toMatchInlineSnapshot(`
      [
        1215,
        "e329ec63",
      ]
    `);
  });
});

describe('saving', () => {
  it('sets aside a farm it cannot read, and can bring it back', () => {
    const kept = new Map<string, string>();
    const store = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    };
    const farm = fresh(1).snapshot();
    const broken = JSON.stringify({ version: 10, farm: { ...farm, drones: undefined } });
    kept.set('sodthis:farminal:save', broken);
    const saves = new Saves(() => store);
    expect([saves.lost, saves.load(), saves.found()]).toEqual([true, null, null]);
    // Playing on writes over the save, but not over what was set aside.
    saves.write(fresh(2));
    expect(kept.get('sodthis:farminal:lost')).toBe(broken);
    // As if the fault had been in the game, and was mended.
    kept.set('sodthis:farminal:lost', JSON.stringify({ version: 10, farm }));
    expect(new Saves(() => store).found()?.hash()).toBe(fresh(1).hash());
  });
  it('keeps the farm and settings', () => {
    const store = memory();
    const farm = fresh(3);
    play(farm, STYLES[0], 9);
    const saves = new Saves(() => store);
    saves.settings.muted = true;
    saves.write(farm);
    expect(Object.keys(store.items)).toEqual([KEY]);
    const back = new Saves(() => store);
    expect(back.settings.muted).toBe(true);
    expect(back.load()?.hash()).toBe(farm.hash());
  });

  it('starts again from a broken save, and says so', () => {
    const good = JSON.parse(JSON.stringify({ version: 10, settings: { muted: true }, farm: fresh(1).snapshot() }));
    const broken: ((s: typeof good) => void)[] = [
      (s) => (s.version = 99),
      (s) => (s.farm.tile = s.farm.tile.slice(1)),
      (s) => (s.farm.tile[3] = 77),
      (s) => (s.farm.money = 'lots'),
      (s) => (s.farm.price = [1, 1, 1, null]),
      (s) => (s.farm.ahead = []),
      (s) => (s.farm.hands = [{ x: 1, y: 1 }]),
      (s) => (s.farm = { day: 4 }),
    ];
    for (const spoil of broken) {
      const s = structuredClone(good);
      spoil(s);
      const saves = new Saves(() => memory({ [KEY]: JSON.stringify(s) }));
      expect(saves.load()).toBe(null);
      expect(saves.lost).toBe(true);
      expect(saves.settings.muted).toBe(true);
    }
    for (const text of ['{', 'null', '7', '[]', '{"settings":3}'])
      expect(new Saves(() => memory({ [KEY]: text })).load()).toBe(null);
  });

  // Real saves, one a line, each written by the version it came from. When the save changes, add one more.
  const old = readFileSync(new URL('./fixtures/saves.txt', import.meta.url), 'utf8')
    .trim()
    .split('\n');
  it.each(old.map((text, i) => [i + 1, text] as const))('brings a farm along from version %i', (version, text) => {
    const { farm: was, ...rest } = JSON.parse(text);
    expect(rest.version).toBe(version);
    const saves = new Saves(() => memory({ [KEY]: text }));
    const farm = saves.load();
    if (!farm) throw new Error('Lost');
    expect([farm.day, farm.money, farm.hands.length]).toEqual([was.day, was.money, was.hands.length]);
    expect(farm.stock.slice(0, was.stock.length)).toEqual(was.stock);
    const count = (tile: number[] | Uint8Array, t: number): number => [...tile].filter((v) => v === t).length;
    for (const t of [T.road, T.silo, T.well, T.pipe, T.factory, T.paddock])
      expect(count(farm.tile, t)).toBe(count(was.tile, t));
    if (version > 1) expect([farm.house, count(farm.tile, T.crop)]).toEqual([was.house, count(was.tile, T.crop)]);
    // In versions 2 and 3 each hedge filled a tile. The land comes back, and the hedge goes round it.
    if (count(was.tile, 8) > 0) expect(farm.hedges.includes(1)).toBe(true);
    if (was.hedges) expect(count(farm.hedges, 1)).toBe(was.hedges.length);
    for (let d = 0; d < 5; d++) expect(farm.run({ do: 'day' })).toBe(true);
    expect(Farm.restore(farm.snapshot()).hash()).toBe(farm.hash());
  });

  it('carries on without storage', () => {
    const saves = new Saves(() => {
      throw new Error('SecurityError');
    });
    saves.write(fresh(1));
    expect(saves.load()?.day).toBe(1);
  });
});
