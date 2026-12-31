import { describe, expect, it } from 'vitest';
import { Steering } from '../src/input/steer';
import { AIM_MAX } from '../src/sim';

/** Slides by `px` in 1 px moves, each taking `ms`. Returns the time afterwards. */
function slide(s: Steering, from: number, px: number, ms: number, t = 0): number {
  for (let i = 1; i <= Math.abs(px); i++) s.slide(from + Math.sign(px) * i, (t += ms));
  return t;
}

describe('thumb steering', () => {
  it('starts from the previous aim, wherever the thumb lands', () => {
    expect(new Steering(120, 5, 0).value).toBe(120);
    expect(new Steering(120, 380, 0).value).toBe(120);
  });

  it('is fine when slow and coarse when quick', () => {
    const slow = new Steering(0, 100, 0);
    slide(slow, 100, 40, 30);
    expect(slow.value).toBe(12);
    const quick = new Steering(0, 100, 0);
    for (let i = 1; i <= 9; i++) quick.slide(100 + i * 16, i * 16);
    expect(quick.value).toBeGreaterThan(AIM_MAX * 0.9);
  });

  it('can reach any single aim step', () => {
    const s = new Steering(0, 0, 0);
    const seen = new Set<number>();
    for (let i = 1; i <= 200; i++) seen.add(s.slide(i, i * 30));
    for (let a = 1; a <= 60; a++) expect(seen.has(a)).toBe(true);
  });

  it('stops at the limits and comes straight back', () => {
    const s = new Steering(AIM_MAX, 0, 0);
    expect(s.slide(500, 100)).toBe(AIM_MAX);
    expect(s.slide(480, 110)).toBeLessThan(AIM_MAX);
  });

  it('ignores the twitch of the thumb lifting off, but not a real flick', () => {
    const s = new Steering(0, 100, 0);
    const t = slide(s, 100, 40, 30);
    s.slide(143, t + 230);
    expect(s.release(t + 240)).toBe(12);
    const flick = new Steering(0, 100, 0);
    flick.slide(160, 30);
    expect(flick.release(40)).toBeGreaterThan(100);
  });

  it('does not fire on a tap', () => {
    const s = new Steering(50, 100, 0);
    s.slide(100, 20);
    expect(s.release(40)).toBeNull();
  });
});
