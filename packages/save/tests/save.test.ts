import { describe, expect, it } from 'vitest';
import { SaveSlot } from '../src';

const memory = (items: Record<string, string> = {}) => ({
  items,
  getItem: (k: string) => items[k] ?? null,
  setItem: (k: string, v: string) => {
    items[k] = v;
  },
});
const slot = (store: ReturnType<typeof memory>) => new SaveSlot('game', 'game-v1', () => store);

describe('SaveSlot', () => {
  it('saves under the Sod This key', () => {
    const store = memory();
    slot(store).write({ won: ['a'] });
    expect(store.items).toEqual({ 'sodthis:game:save': '{"won":["a"]}' });
    expect(slot(store).read()).toEqual({ won: ['a'] });
  });

  it('copies an old save across, once', () => {
    const store = memory({ 'game-v1': '{"won":["old"]}' });
    expect(slot(store).read()).toEqual({ won: ['old'] });
    expect(store.items['sodthis:game:save']).toBe('{"won":["old"]}');
    store.items['game-v1'] = '{"won":["changed later"]}';
    expect(slot(store).read()).toEqual({ won: ['old'] });
  });

  it('works for a game with no old save', () => {
    const store = memory();
    const fresh = new SaveSlot('game', null, () => store);
    expect(fresh.read()).toEqual({});
    fresh.write({ won: ['a'] });
    expect(fresh.read()).toEqual({ won: ['a'] });
  });

  it('never overwrites newer data with an old save', () => {
    const store = memory({ 'game-v1': '{"won":["old"]}', 'sodthis:game:save': '{"won":["new"]}' });
    expect(slot(store).read()).toEqual({ won: ['new'] });
    expect(store.items['sodthis:game:save']).toBe('{"won":["new"]}');
  });

  it('still reads the old save when storage is full', () => {
    const store = {
      ...memory({ 'game-v1': '{"won":["old"]}' }),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(slot(store).read()).toEqual({ won: ['old'] });
    expect(() => slot(store).write({})).not.toThrow();
  });

  it('copes with blocked storage and rubbish', () => {
    const blocked = new SaveSlot('game', 'game-v1', () => {
      throw new Error('SecurityError');
    });
    expect(blocked.read()).toEqual({});
    expect(() => blocked.write({})).not.toThrow();
    for (const text of ['{', 'null', '7']) expect(slot(memory({ 'sodthis:game:save': text })).read()).toEqual({});
  });
});
