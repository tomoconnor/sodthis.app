import { expect, it } from 'vitest';
import { LEVEL } from '../src/content';
import { cluster, idle, play, type Recording, replay } from '../tools/bots';
import saved from './fixtures/slice.json';

it('the recorded win still wins, to the bit', () => {
  const sim = replay(LEVEL, saved.recording as Recording);
  expect(sim.phase).toBe('won');
  expect(sim.safe).toBe(saved.left);
  expect(sim.hash()).toBe(saved.hash);
});

it('doing nothing loses, and piling everything up costs slices', () => {
  expect(play(LEVEL, idle).won).toBe(false);
  expect(play(LEVEL, cluster).left).toBeLessThan(8);
});
