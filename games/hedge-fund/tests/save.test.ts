import { expect, it } from 'vitest';
import { SaveFile } from '../src/save';

function memory(initial?: string) {
  let v = initial ?? null;
  return {
    getItem: () => v,
    setItem: (_: string, s: string) => {
      v = s;
    },
  };
}

it('remembers wins and settings, once each', () => {
  const store = memory();
  const a = new SaveFile(() => store);
  a.win('x');
  a.win('x');
  a.data.muted = true;
  a.write();
  expect(new SaveFile(() => store).data).toEqual({
    won: ['x'],
    muted: true,
    reducedMotion: null,
    bestRounds: 0,
    run: null,
  });
});

it('plays on when storage is blocked', () => {
  const s = new SaveFile(() => {
    throw new Error('SecurityError');
  });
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

it('keeps an endless run between visits, and drops one that makes no sense', () => {
  const store = memory();
  const a = new SaveFile(() => store);
  const run = { seed: 4294967295, round: 12, health: 0.4, killed: 123456789 };
  a.data.run = run;
  a.data.bestRounds = 11;
  a.write();
  expect(new SaveFile(() => store).data).toMatchObject({ bestRounds: 11, run });
  for (const bad of [{ ...run, round: 0 }, { ...run, health: 2 }, { ...run, health: null }, { ...run, seed: 'x' }, 7]) {
    expect(new SaveFile(() => memory(JSON.stringify({ run: bad, bestRounds: -3 }))).data).toMatchObject({
      bestRounds: 0,
      run: null,
    });
  }
});

it('brings over a save from before Sod This', () => {
  const items: Record<string, string> = { 'hedge-fund-v1': '{"won":["stacked"],"muted":true,"bestRounds":4}' };
  const store = {
    getItem: (k: string) => items[k] ?? null,
    setItem: (k: string, v: string) => {
      items[k] = v;
    },
  };
  expect(new SaveFile(() => store).data).toMatchObject({ won: ['stacked'], muted: true, bestRounds: 4 });
  expect(items['sodthis:hedge-fund:save']).toBe(items['hedge-fund-v1']);
});
