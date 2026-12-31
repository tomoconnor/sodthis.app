import { describe, expect, it } from 'vitest';
import { LevelError, maxBlueTotal, parseLevel } from '../src/levels/loader';
import { makeLevel } from './helpers';

const rail = { x: 5, y: 10, w: 0.5, h: 8 };
const gate = (multiplier: number, y = 12) => ({ x: 0, y, w: 5, multiplier });

describe('level loader', () => {
  it('returns a valid level unchanged', () => {
    const level = makeLevel({ rails: [rail], gates: [gate(5)], hedges: [{ x: 0, y: 9, w: 5, h: 1, health: 3 }] });
    expect(parseLevel(JSON.parse(JSON.stringify(level)))).toEqual(level);
  });

  it.each<[string, string, object]>([
    ['an unknown field', 'level.gems', { gems: 1 }],
    ['a blank intro', 'intro', { intro: ' ' }],
    ['a fractional multiplier', 'gates[0].multiplier', { gates: [gate(2.5)] }],
    ['a multiplier of 100', 'gates[0].multiplier', { gates: [gate(100)] }],
    ['a gate off the field', 'gates[0]', { gates: [{ x: 6, y: 12, w: 5, multiplier: 2 }] }],
    ['a misaligned railing', 'rails[0].x', { rails: [{ ...rail, x: 5.2 }] }],
    ['a railing in the horde', 'rails[0]', { rails: [{ ...rail, h: 28 }] }],
    ['overlapping hedge and railing', 'hedges[0]', { rails: [rail], hedges: [{ x: 4, y: 10, w: 2, h: 1, health: 1 }] }],
    ['a hedge with no health', 'hedges[0].health', { hedges: [{ x: 4, y: 10, w: 2, h: 1, health: 0 }] }],
    ['railings that seal the field', 'rails', { rails: [{ x: 0, y: 10, w: 10, h: 1 }] }],
    ['a hedge over the horde’s entrance', 'hedges', { hedges: [{ x: 0, y: 39, w: 10, h: 1, health: 1 }] }],
    ['an empty horde', 'horde.size', { horde: { size: 0, speed: 1, frontY: 34 } }],
    ['a fractional horde', 'horde.size', { horde: { size: 1.5, speed: 1, frontY: 34 } }],
    ['a NaN speed', 'horde.speed', { horde: { size: 5, speed: NaN, frontY: 34 } }],
    ['no health', 'player.health', { player: { health: 0 } }],
    ['a cannon that never fires', 'cannon.fireRate', { cannon: { fireRate: 0, startX: 5 } }],
  ])('rejects %s', (_, path, over) => {
    let error: unknown;
    try {
      parseLevel({ ...makeLevel(), ...over });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(LevelError);
    expect((error as LevelError).path).toBe(path);
  });

  it('keeps an intro, which is optional', () => {
    expect(parseLevel(makeLevel({ intro: 'They run.' })).intro).toBe('They run.');
    expect(parseLevel(makeLevel())).not.toHaveProperty('intro');
  });

  it('rejects missing fields and non-objects', () => {
    const { seed: _, ...rest } = makeLevel();
    expect(() => parseLevel(rest)).toThrow('level.seed: is missing');
    expect(() => parseLevel(null)).toThrow(LevelError);
    expect(() => parseLevel([])).toThrow(LevelError);
  });

  it('accepts three x99 gates but rejects totals beyond exact counting', () => {
    const three = [gate(99, 12), gate(99, 13), gate(99, 14)];
    expect(maxBlueTotal(5, three)).toBe(3001 * 970299);
    expect(() => parseLevel(makeLevel({ gates: three }))).not.toThrow();
    const seven = Array.from({ length: 7 }, (_, i) => gate(99, 12 + i));
    expect(() => parseLevel(makeLevel({ gates: seven }))).toThrow('beyond exact counting');
    expect(() => parseLevel(makeLevel({ horde: { size: 2 ** 53, speed: 1, frontY: 34 } }))).toThrow(LevelError);
  });
});
