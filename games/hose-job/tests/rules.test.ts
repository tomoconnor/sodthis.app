import { describe, expect, it } from 'vitest';
import { History, playShot, Sim, WATER_PER_BRICK, type LevelDef } from '../src/sim';
import { board, finish, ledger } from './helpers';

/** Tank on top. The left door pours on the fire, the right one off the board. Straight up hits nothing. */
const twoDoors = (extra: Partial<LevelDef> = {}): LevelDef =>
  board(
    [
      '.........',
      '#.......#',
      '#.......#',
      '#L#####R#',
      '..#...#..',
      '..#...#..',
      '..#...#..',
      '###......',
      '.........',
      '.........',
    ],
    { L: { kind: 'door', hp: 5 }, R: { kind: 'door', hp: 5 } },
    {
      tanks: [{ x: 1, y: 1, w: 7, h: 2 }],
      balls: 10,
      volleys: 3,
      launcher: { x: 7.5, y: 9.5 },
      fire: { x: 0, y: 5, w: 2, h: 2, need: 4 * WATER_PER_BRICK, look: 'car' },
      ...extra,
    },
  );
const LEFT = (l: LevelDef) => l.bricks.findIndex((b) => b.kind === 'door' && b.x === 1);

describe('winning and losing', () => {
  it('wins once the fire has had enough water', () => {
    const sim = new Sim(twoDoors());
    sim.hp[LEFT(sim.level)] = 0;
    const s = sim.snapshot();
    sim.restore({ ...s, waterActive: true });
    playShot(sim, { aim: 0, recall: 1 });
    expect(sim.phase).toBe('won');
    expect(sim.water.used).toBe(sim.level.fire.need);
  });

  it('loses the moment too little water is left, with volleys to spare', () => {
    const sim = new Sim(twoDoors());
    playShot(sim, { aim: 0 });
    expect(sim.phase).toBe('lost');
    expect(sim.volleysLeft).toBe(2);
    expect(sim.totalWater - sim.water.drained).toBeLessThan(sim.level.fire.need);
    expect(sim.totalWater - sim.water.drained).toBeGreaterThan(sim.level.fire.need - WATER_PER_BRICK);
  });

  it('loses when the volleys run out, but not before the last one has finished', () => {
    const sim = new Sim(twoDoors({ launcher: { x: 4.5, y: 9.5 } }));
    for (const left of [2, 1]) {
      playShot(sim, { aim: 0 });
      expect([sim.phase, sim.volleysLeft]).toEqual(['aim', left]);
    }
    sim.fire(0);
    sim.step();
    expect(sim.phase).toBe('volley');
    finish(sim);
    expect(sim.phase).toBe('lost');
    expect(sim.fire(0)).toBe(false);
  });

  it('can still win on the last volley, after its balls are spent', () => {
    const sim = new Sim(twoDoors({ volleys: 1 }));
    sim.restore({ ...sim.snapshot(), hp: sim.hp.map((h, i) => (i === LEFT(sim.level) ? 0 : h)), waterActive: true });
    playShot(sim, { aim: 0, recall: 0 });
    expect(sim.volleysLeft).toBe(0);
    expect(sim.phase).toBe('won');
  });

  it('keeps the result, and the ledger, while the water runs on afterwards', () => {
    const sim = new Sim(twoDoors());
    playShot(sim, { aim: 0 });
    for (let i = 0; i < 3000 && !sim.idle; i++) {
      sim.step();
      expect(sim.phase).toBe('lost');
      expect(ledger(sim)).toBe(sim.totalWater);
    }
    expect(sim.idle).toBe(true);
  });
});

describe('undo', () => {
  it('puts back every part of the state from before the volley', () => {
    const sim = new Sim(twoDoors({ launcher: { x: 4.5, y: 9.5 } }));
    const history = new History(sim);
    history.fire(60);
    finish(sim);
    const before = sim.hash();
    history.fire(-60);
    finish(sim);
    expect(sim.hash()).not.toBe(before);
    history.undo();
    expect(sim.hash()).toBe(before);
  });

  it('works mid-volley, with water flowing and after losing', () => {
    const sim = new Sim(twoDoors());
    const history = new History(sim);
    const start = sim.hash();
    history.fire(0);
    while (sim.stands(sim.level.bricks.findIndex((b) => b.kind === 'door' && b.x === 7))) sim.step();
    for (let i = 0; i < 10; i++) sim.step();
    history.undo();
    expect(sim.hash()).toBe(start);
    history.fire(0);
    finish(sim);
    expect(sim.phase).toBe('lost');
    history.undo();
    expect(sim.hash()).toBe(start);
    expect(history.undo()).toBe(false);
  });

  it('gives the same result when the volley is fired again', () => {
    const sim = new Sim(twoDoors());
    const history = new History(sim);
    const play = () => {
      history.fire(-37);
      finish(sim);
      return sim.hash();
    };
    const first = play();
    history.undo();
    expect(play()).toBe(first);
  });

  it('restart goes all the way back', () => {
    const sim = new Sim(twoDoors({ launcher: { x: 4.5, y: 9.5 } }));
    const history = new History(sim);
    const start = sim.hash();
    for (const aim of [10, 20]) {
      history.fire(aim);
      finish(sim);
    }
    history.restart();
    expect(sim.hash()).toBe(start);
    expect(history.canUndo).toBe(false);
  });
});

describe('determinism', () => {
  const run = (seed: number, aims: number[]) => {
    const sim = new Sim(twoDoors({ seed, pickups: [{ kind: 'split', x: 7.5, y: 6.5 }], fire: twoDoors().fire }));
    const hashes: string[] = [];
    for (const aim of aims) {
      sim.fire(aim);
      while (sim.phase === 'volley') {
        sim.step();
        hashes.push(sim.hash());
      }
    }
    return hashes;
  };

  it('gives the same hash on every tick for the same seed and inputs', () => {
    expect(run(5, [-200, 20])).toEqual(run(5, [-200, 20]));
  });

  it('differs for a different seed or aim', () => {
    const last = (h: string[]) => h[h.length - 1];
    expect(last(run(5, [-200]))).not.toBe(last(run(6, [-200])));
    expect(last(run(5, [-200]))).not.toBe(last(run(5, [-201])));
  });

  it('has a pinned hash, so a change to the rules cannot slip by unnoticed', () => {
    const h = run(5, [-200, 20]);
    expect(h[h.length - 1]).toMatchInlineSnapshot(`"22bf32c8"`);
  });

  it('does nothing at all while aiming', () => {
    const sim = new Sim(twoDoors());
    const before = sim.hash();
    for (let i = 0; i < 100; i++) sim.step();
    expect(sim.hash()).toBe(before);
  });
});
