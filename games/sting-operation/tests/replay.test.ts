import { expect, it } from 'vitest';
import { LEVEL } from '../src/content';
import { idle, play, type Recording, replay, spread } from '../tools/bots';
import saved from './fixtures/slice.json';

it('the recorded win still wins, to the bit', () => {
  const sim = replay(LEVEL, saved.recording as Recording);
  expect(sim.phase).toBe('won');
  expect(sim.safe).toBe(saved.left);
  expect(sim.hash()).toBe(saved.hash);
});

it('doing nothing loses, and so does ignoring where they fly', () => {
  expect(play(LEVEL, idle).won).toBe(false);
  expect(play(LEVEL, spread).won).toBe(false);
});
