import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { playShot, Sim, type LevelDef, type Shot } from '../src/sim';

interface Solution {
  level: string;
  shots: Shot[];
}

const read = (file: string): Solution => JSON.parse(readFileSync(`solutions/${file}`, 'utf8'));
const solutions = readdirSync('solutions').map(read);

function play(level: LevelDef, shots: readonly Shot[]): Sim {
  const sim = new Sim(level);
  for (const s of shots) playShot(sim, s);
  return sim;
}

describe.each(LEVELS.map((l) => [l.id, l] as const))('level %s', (id, level) => {
  const shots = solutions.find((s) => s.level === id)?.shots ?? [];

  it('has a saved solution that wins', () => {
    expect(play(level, shots).phase).toBe('won');
  });

  it('does not need a pixel-perfect shot', () => {
    for (let d = -5; d <= 5; d++) {
      expect(play(level, shots.map((s) => ({ ...s, aim: s.aim + d }))).phase).toBe('won');
    }
  });
});

it('in the first level, the obvious shot breaks the wrong door and loses', () => {
  const level = LEVELS[0];
  const doors = level.bricks.map((b, i) => ({ b, i })).filter(({ b }) => b.kind === 'door');
  const right = doors.find(({ b }) => b.h > 1)!.i;
  const wrong = doors.find(({ b }) => b.w > 1)!.i;
  for (const aim of [-20, 0, 20]) {
    const sim = play(level, [{ aim }]);
    expect(sim.phase).toBe('lost');
    expect(sim.volleysLeft).toBeGreaterThan(0);
    expect([sim.stands(wrong), sim.stands(right)]).toEqual([false, true]);
  }
});

it('the first level uses numbered bricks and doors only', () => {
  expect(new Set(LEVELS[0].bricks.map((b) => b.kind))).toEqual(new Set(['brick', 'door']));
  expect(LEVELS[0].pickups).toHaveLength(0);
});
