import { describe, expect, it } from 'vitest';
import { load, save, type Saved } from '../src/storage';

const EMPTY: Saved = { done: [], last: '', muted: false, symbols: false, sweep: false };
const memory = (initial?: string): (() => Storage) => {
  let value = initial ?? null;
  return () => ({ getItem: () => value, setItem: (_: string, v: string) => (value = v) }) as unknown as Storage;
};

describe('saved progress', () => {
  it('round-trips', () => {
    const storage = memory();
    const saved: Saved = { done: ['strata'], last: 'delta', muted: true, symbols: true, sweep: true };
    save(saved, storage);
    expect(load(storage)).toEqual(saved);
  });

  it('copes when storage is missing, blocked or full', () => {
    const blocked = (): Storage => {
      throw new Error('SecurityError');
    };
    expect(load(blocked)).toEqual(EMPTY);
    expect(() => save(EMPTY, blocked)).not.toThrow();
    expect(load()).toEqual(EMPTY);
    expect(() => save(EMPTY)).not.toThrow();
  });

  it('ignores damaged data', () => {
    for (const bad of ['{', 'null', '[]', '7', '{"done":3,"last":[],"sweep":"yes"}']) {
      expect(load(memory(bad))).toEqual(EMPTY);
    }
    expect(load(memory('{"done":["a",1,"b"]}')).done).toEqual(['a', 'b']);
  });

  it('brings over a save from before Sod This', () => {
    const items: Record<string, string> = { 'silt.v1': '{"done":["strata"],"last":"delta","sweep":true}' };
    const storage = () => ({
      getItem: (k: string) => items[k] ?? null,
      setItem: (k: string, v: string) => {
        items[k] = v;
      },
    });
    expect(load(storage)).toEqual({ ...EMPTY, done: ['strata'], last: 'delta', sweep: true });
    expect(items['sodthis:silt:save']).toBe(items['silt.v1']);
  });
});
