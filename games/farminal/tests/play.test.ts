import { describe, expect, it } from 'vitest';
import { Saves } from '../src/save';
import { type Command, Farm } from '../src/sim';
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
        1384,
        "1f04ac41",
      ]
    `);
  });
});

describe('saving', () => {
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
    const good = JSON.parse(JSON.stringify({ version: 1, settings: { muted: true }, farm: fresh(1).snapshot() }));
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

  it('carries on without storage', () => {
    const saves = new Saves(() => {
      throw new Error('SecurityError');
    });
    saves.write(fresh(1));
    expect(saves.load()?.day).toBe(1);
  });
});
