import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { LOOKS } from '../src/render/burning';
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
      expect(
        play(
          level,
          shots.map((s) => ({ ...s, aim: s.aim + d })),
        ).phase,
      ).toBe('won');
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

it('has at least ten levels, with unique ids, in file order', () => {
  expect(LEVELS.length).toBeGreaterThanOrEqual(10);
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  expect(solutions).toHaveLength(LEVELS.length);
});

it('introduces at most one new kind of brick or pickup per level', () => {
  const seen = new Set<string>(['brick', 'door']);
  for (const l of LEVELS) {
    const fresh = new Set([...l.bricks, ...l.pickups].map((t) => t.kind as string).filter((k) => !seen.has(k)));
    expect([l.id, fresh.size <= 1]).toEqual([l.id, true]);
    fresh.forEach((k) => seen.add(k));
  }
  expect([...seen].sort()).toEqual([
    'bomb',
    'brick',
    'deflector',
    'door',
    'double',
    'oneway',
    'pierce',
    'split',
    'steel',
  ]);
});

it('has art for everything that is on fire, and never the same thing twice', () => {
  const looks = LEVELS.map((l) => l.fire.look);
  for (const look of looks) expect(Object.keys(LOOKS)).toContain(look);
  expect(new Set(looks).size).toBe(looks.length);
});

it('each pickup matters: the saved solution fails without it', () => {
  for (const l of LEVELS.filter((level) => level.pickups.length > 0)) {
    const shots = solutions.find((s) => s.level === l.id)!.shots;
    expect([l.id, play({ ...l, pickups: [] }, shots).phase === 'won']).toEqual([l.id, false]);
  }
});

it('needing both tanks takes more than one volley', () => {
  const level = LEVELS.find((l) => l.id === 'piano')!;
  for (let aim = -424; aim <= 424; aim += 8) expect(play(level, [{ aim }]).phase).not.toBe('won');
});

it('the last level is only rarely won by one lucky volley', () => {
  const level = LEVELS.find((l) => l.id === 'engine')!;
  let tried = 0;
  let won = 0;
  for (let aim = -428; aim <= 428; aim += 4, tried++) if (play(level, [{ aim }]).phase === 'won') won++;
  expect(won / tried).toBeLessThan(0.05);
});

it('in the last level, opening the tank first loses', () => {
  const level = LEVELS.find((l) => l.id === 'engine')!;
  for (let aim = 243; aim <= 253; aim++) expect([aim, play(level, [{ aim }]).phase]).toEqual([aim, 'lost']);
});

it('the first level uses numbered bricks and doors only', () => {
  expect(new Set(LEVELS[0].bricks.map((b) => b.kind))).toEqual(new Set(['brick', 'door']));
  expect(LEVELS[0].pickups).toHaveLength(0);
});
