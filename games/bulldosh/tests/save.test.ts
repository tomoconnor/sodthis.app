import { describe, expect, it } from 'vitest';
import { LEVEL } from '../src/content';
import { Saves } from '../src/save';
import { Sim } from '../src/sim';
import { run, UP, wander } from './helpers';

const KEY = 'sodthis:bulldosh:save';
const memory = (items: Record<string, string> = {}) => ({
  items,
  getItem: (k: string) => items[k] ?? null,
  setItem: (k: string, v: string) => {
    items[k] = v;
  },
});

describe('saved games', () => {
  it('starts afresh with nothing saved', () => {
    const got = new Saves(LEVEL, () => memory()).load();
    expect(got).toMatchObject({ resumed: false, lost: false, muted: false });
    expect(got.sim.hash()).toBe(new Sim(LEVEL).hash());
  });

  it('carries on exactly where it stopped, and remembers the sound setting', () => {
    const store = memory();
    const sim = new Sim(LEVEL);
    for (const input of wander(4, 900)) sim.step(input);
    new Saves(LEVEL, () => store).write(sim, true);
    expect(Object.keys(store.items)).toEqual([KEY]);
    const got = new Saves(LEVEL, () => store).load();
    expect(got).toMatchObject({ resumed: true, lost: false, muted: true });
    run(sim, UP, 200);
    run(got.sim, UP, 200);
    expect(got.sim.hash()).toBe(sim.hash());
  });

  it.each([
    ['cut short', '{"sim":{"version":2,"le', false],
    ['of the wrong type', '{"sim":7}', true],
    ['empty inside', '{"sim":{}}', true],
    ['with holes', '{"sim":{"version":2,"level":"quarry","paid":null}}', true],
  ])('starts a new game from a save that is %s', (_, text, lost) => {
    const got = new Saves(LEVEL, () => memory({ [KEY]: text })).load();
    expect(got.lost).toBe(lost);
    expect(got.sim.hash()).toBe(new Sim(LEVEL).hash());
  });

  it('plays on without storage', () => {
    const saves = new Saves(LEVEL, () => {
      throw new Error('SecurityError');
    });
    expect(saves.load().resumed).toBe(false);
    expect(() => saves.write(new Sim(LEVEL), false)).not.toThrow();
  });
});
