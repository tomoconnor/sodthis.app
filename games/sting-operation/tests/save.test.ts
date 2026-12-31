import type { Store } from '@sodthis/save';
import { expect, it } from 'vitest';
import { Saves } from '../src/save';

const KEY = 'sodthis:sting-operation:save';
const store = (raw?: string) => {
  const data = new Map<string, string>(raw === undefined ? [] : [[KEY, raw]]);
  const it: Store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  return { data, open: () => new Saves(() => it) };
};

it('keeps settings and the best score, and never a worse one', () => {
  const s = store();
  const first = s.open();
  first.settings.muted = true;
  expect(first.won('slice', 5)).toBe(true);
  expect(first.won('slice', 4)).toBe(false);
  const next = s.open();
  expect(next.settings.muted).toBe(true);
  expect(next.best).toEqual({ slice: 5 });
  expect([...s.data.keys()]).toEqual([KEY]);
});

it.each(['', 'null', '[]', '{', '"x"', '{"settings":7,"best":[9]}', '{"best":{"slice":99,"a":"8","b":-1}}'])(
  'copes with a damaged save: %s',
  (raw) => {
    const saves = store(raw).open();
    expect(saves.best).toEqual({});
    expect(saves.settings).toEqual({ muted: false, still: null, simple: false, danger: true, smell: false });
  },
);

it('copes with no storage at all', () => {
  const saves = new Saves(() => {
    throw new Error('blocked');
  });
  expect(saves.won('slice', 3)).toBe(true);
  expect(saves.best).toEqual({ slice: 3 });
});

it('opens the first level, any already won, and the one after a win', () => {
  const saves = store().open();
  const open = () => ['a', 'b', 'c', 'd'].map((_, i, ids) => saves.open(ids, i));
  expect(open()).toEqual([true, false, false, false]);
  saves.won('b', 3);
  expect(open()).toEqual([true, true, true, false]);
});
