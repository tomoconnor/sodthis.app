import { describe, expect, it } from 'vitest';
import { SaveFile } from '../src/save';

const memory = (start: Record<string, string> = {}) => {
  const items = { ...start };
  return { items, getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => void (items[k] = v) };
};

describe('saved progress', () => {
  it('survives a reload', () => {
    const store = memory();
    const a = new SaveFile(() => store);
    a.win('toaster');
    a.win('toaster');
    a.set({ muted: true, last: 'sofa', reducedMotion: false });
    expect(new SaveFile(() => store).data).toEqual({
      won: ['toaster'],
      last: 'sofa',
      muted: true,
      reducedMotion: false,
    });
  });

  it('carries on in memory when storage is blocked', () => {
    const save = new SaveFile(() => {
      throw new Error('SecurityError');
    });
    save.win('cake');
    expect(save.data.won).toEqual(['cake']);
  });

  it('carries on when storage is full', () => {
    const save = new SaveFile(() => ({
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    }));
    save.win('cake');
    expect(save.data.won).toEqual(['cake']);
  });

  it('ignores rubbish', () => {
    for (const text of ['{', 'null', '7', '{"won":3,"muted":"yes","last":4}', '[]']) {
      expect(new SaveFile(() => memory({ 'sodthis:hose-job:save': text })).data).toEqual({
        won: [],
        last: '',
        muted: false,
        reducedMotion: null,
      });
    }
  });

  it('brings over a save from before Sod This', () => {
    const store = memory({ 'hose-job-v1': '{"won":["toaster"],"last":"sofa","muted":true,"reducedMotion":true}' });
    expect(new SaveFile(() => store).data).toEqual({
      won: ['toaster'],
      last: 'sofa',
      muted: true,
      reducedMotion: true,
    });
    expect(store.items['sodthis:hose-job:save']).toBe(store.items['hose-job-v1']);
  });
});
