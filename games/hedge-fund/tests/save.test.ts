import { expect, it } from 'vitest';
import { SaveFile } from '../src/save';

function memory(initial?: string) {
  let v = initial ?? null;
  return { getItem: () => v, setItem: (_: string, s: string) => { v = s; } };
}

it('remembers wins and settings, once each', () => {
  const store = memory();
  const a = new SaveFile(() => store);
  a.win('x');
  a.win('x');
  a.data.muted = true;
  a.write();
  expect(new SaveFile(() => store).data).toEqual({ won: ['x'], muted: true, reducedMotion: null });
});

it('plays on when storage is blocked', () => {
  const s = new SaveFile(() => { throw new Error('SecurityError'); });
  expect(() => s.win('x')).not.toThrow();
  expect(s.data.won).toEqual(['x']);
});

it('ignores corrupt saves', () => {
  for (const raw of ['{oops', 'null', '7', '{"won":[1,"ok"],"muted":"yes"}']) {
    const { data } = new SaveFile(() => memory(raw));
    expect(data.muted).toBe(false);
    expect(data.won.every((w) => typeof w === 'string')).toBe(true);
  }
});
