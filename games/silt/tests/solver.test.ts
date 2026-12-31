import { describe, expect, it } from 'vitest';
import { parseLevel } from '../src/levels/loader';
import { replay, shorten, solve } from '../tools/solver';
import { levelJson, type Spec } from './helpers';

const tray = (color: string) => ({ x: 0, y: 0, w: 2, h: 1, sand: [{ color, x: 0, y: 0, w: 2, h: 1 }] });
const easy: Spec = { cols: 2, rows: 4, trays: [tray('clay')], blocks: [{ color: 'clay', x: 0, y: 3, w: 2, h: 1 }] };
/** The same, with a wall across the way up. */
const sealed: Spec = { ...easy, walls: [{ x: 0, y: 2, w: 1, h: 1 }] };

describe('the solver', () => {
  it('finds a line that replays to a win', () => {
    const level = parseLevel(levelJson(easy));
    const result = solve(level);
    if (result.status !== 'solved') throw new Error(result.status);
    expect(result.moves).toEqual([{ block: 0, x: 0, y: 1 }]);
    expect(replay(level, result.moves).won).toBe(true);
  });

  it('says exhausted only when everything has been tried', () => {
    expect(solve(parseLevel(levelJson(sealed))).status).toBe('exhausted');
  });

  it('reports hitting a limit as a limit, not as unsolvable', () => {
    const level = parseLevel(levelJson(easy));
    expect(solve(level, { maxNodes: 0 })).toMatchObject({ status: 'limit', reason: 'nodes' });
    expect(solve(level, { maxMs: -1 })).toMatchObject({ status: 'limit', reason: 'time' });
  });

  it('is repeatable', () => {
    const level = parseLevel(levelJson(easy));
    expect({ ...solve(level), ms: 0 }).toEqual({ ...solve(level), ms: 0 });
  });

  it('drops moves that are not needed, and rejects illegal lines', () => {
    const level = parseLevel(levelJson(easy));
    const padded = [
      { block: 0, x: 0, y: 2 },
      { block: 0, x: 0, y: 1 },
    ];
    expect(shorten(level, padded)).toEqual([{ block: 0, x: 0, y: 1 }]);
    expect(replay(level, [{ block: 0, x: 1, y: 1 }]).won).toBe(false);
  });
});
