import { describe, expect, it } from 'vitest';
import { WATER_PER_BRICK, type LevelDef } from '../src/sim';
import { solve, wins } from '../tools/solver';
import { board } from './helpers';

/** A tank straight above the fire, whose floor is a door. `gap` opens the way in from below. */
const level = (gap: string, extra: Partial<LevelDef> = {}): LevelDef =>
  board(
    ['#######', '#....#.', '#DDDD#.', `#....${gap}.`, '#....#.', '######.', '.......', '.......'],
    { D: { kind: 'brick', hp: 1 } },
    {
      tanks: [{ x: 1, y: 1, w: 4, h: 1 }],
      balls: 3,
      volleys: 1,
      fire: { x: 1, y: 4, w: 4, h: 1, need: 1 * WATER_PER_BRICK, look: 'car' },
      ...extra,
    },
  );

describe('solver', () => {
  it('finds a solution, and it replays to a win', () => {
    const l = level('.');
    const r = solve(l, { step: 2 });
    expect(r.status).toBe('solved');
    expect(wins(l, r.shots)).toBe(true);
    expect(r.windows).toHaveLength(r.shots.length);
  });

  it('says exhausted only after trying every aim', () => {
    const r = solve(level('#'), { step: 1 });
    expect(r.status).toBe('exhausted');
    expect(r.runs).toBe(861);
  });

  it('says limit, not exhausted, when it skipped aims, dropped positions or ran out', () => {
    expect(solve(level('#'), { step: 2 }).status).toBe('limit');
    expect(solve(level('#'), { step: 1, maxRuns: 50 }).status).toBe('limit');
    const busy = board(
      ['......', '.9..9.', '..99..', '......', '......', '......'],
      { 9: { hp: 200 } },
      {
        volleys: 2,
        balls: 5,
        tanks: [{ x: 0, y: 0, w: 1, h: 1 }],
        fire: { x: 0, y: 4, w: 1, h: 1, need: WATER_PER_BRICK, look: 'car' },
      },
    );
    expect(solve(busy, { step: 1, beam: 2, maxRuns: 4000 }).status).toBe('limit');
  });
});
