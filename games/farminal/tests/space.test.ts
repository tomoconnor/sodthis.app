import { Mulberry32, StateHash } from '@sodthis/sim-core';
import { describe, expect, it } from 'vitest';
import {
  apart,
  ATTACKS,
  BESIDE,
  FARM,
  Farm,
  GATES,
  HOME_STAR,
  LAND_SQUARES,
  LINK,
  RIPE,
  SHOT,
  SLIPS,
  SORRY,
  Space,
  type SpaceAct,
  STARS,
  STRAY,
  TERRAIN,
  WILD,
  World,
} from '../src/sim';
import { playSpace, SPACE_STYLES } from '../tools/space-bot';

const ok = (space: Space, a: SpaceAct): void => expect(space.run(a), space.refusal(a) ?? a.act).toBe(true);
const years = (space: Space, n: number): void => {
  for (let i = 0; i < n; i++) ok(space, { act: 'year' });
};
const hash = (space: Space): string => {
  const h = new StateHash();
  space.hash(h);
  return h.digest();
};
const copy = (space: Space): Space => Space.restore(JSON.parse(JSON.stringify(space.snapshot())));
/** Some stars already farmed, with nothing to choose and no accidents to come. */
const farmed = (...stars: number[]): Space => {
  const space = new Space();
  for (const i of stars) {
    space.state[i] = FARM;
    space.age[i] = RIPE;
  }
  space.picks = [9, 9, 9];
  space.slips = SLIPS.length;
  space.most = space.count;
  return space;
};
/** Groups of stars that links alone can join. */
const groups = (): number[][] => {
  const left = new Set(STARS.map((_, i) => i));
  const out: number[][] = [];
  for (const first of left) {
    const group = new Set([first]);
    for (const i of group) for (const n of BESIDE[i]) group.add(n);
    for (const i of group) left.delete(i);
    out.push([...group]);
  }
  return out;
};
const [HERE] = groups();
const near = BESIDE[HOME_STAR][0];

describe('the starfield', () => {
  it('has islands that only a gate can keep in touch, and enough gates for them', () => {
    expect(groups().length).toBeGreaterThan(2);
    expect(GATES.length).toBeGreaterThanOrEqual(groups().length - 1);
  });
  it('can all be reached from home', () => {
    const seen = new Set([HOME_STAR]);
    for (const i of seen) STARS.forEach((_, n) => apart(i, n) <= SHOT && seen.add(n));
    expect(seen.size).toBe(STARS.length);
  });
  it('leaves room for a finger between stars', () => {
    STARS.forEach((_, a) => STARS.forEach((__, b) => a !== b && expect(apart(a, b)).toBeGreaterThan(3.5)));
  });
});

describe('probes', () => {
  it('cost probes, take time, and make more once they have settled', () => {
    const space = new Space();
    const { probes, income } = space;
    ok(space, { act: 'send', star: near });
    expect(space.probes).toBeLessThan(probes);
    expect(space.refusal({ act: 'send', star: near })).toBe('A probe is on its way.');
    years(space, 4);
    expect(space.state[near]).toBe(FARM);
    expect(space.income).toBe(income);
    years(space, RIPE);
    expect(space.income).toBeGreaterThan(income);
  });
  it('can only go so far', () => {
    const space = new Space();
    space.probes = 1e6;
    const far = STARS.findIndex((_, i) => apart(HOME_STAR, i) > SHOT);
    expect(space.refusal({ act: 'send', star: far })).toBe('Too far away for now.');
  });
  it('go by themselves once they may', () => {
    const space = farmed(...HERE.slice(0, 12));
    space.probes = 1e4;
    ok(space, { act: 'alone' });
    years(space, 1);
    expect(space.flights).toHaveLength(2);
  });
});

describe('keeping in touch', () => {
  /** The farms in the first group, and one of them that is out of touch. */
  const spread = (): { space: Space; out: number } => {
    const space = farmed(...HERE);
    const touch = space.touch();
    // The first to turn: there is a limit to how many may go at once.
    return { space, out: touch.findIndex((on, i) => HERE.includes(i) && !on) };
  };
  it('fails far from home, and then a farm goes astray', () => {
    const { space, out } = spread();
    expect(out).toBeGreaterThan(0);
    years(space, space.turns - 1);
    expect(space.state[out]).toBe(FARM);
    years(space, 1);
    expect(space.state[out]).toBe(STRAY);
  });
  it('comes back with a check on the way, or a gate', () => {
    const { space, out } = spread();
    ok(space, { act: 'gate', from: HOME_STAR, to: out });
    expect(space.touch()[out]).toBe(true);
    ok(space, { act: 'close', star: out });
    expect(space.touch()[out]).toBe(false);
    const helped = HERE.some((i) => {
      if (i === HOME_STAR || !space.touch()[i]) return false;
      space.checks[i] = 1;
      const on = space.touch()[out];
      space.checks[i] = 0;
      return on;
    });
    expect(helped).toBe(true);
  });
  it('says which farms would help as relays, and changes nothing by asking', () => {
    const { space, out } = spread();
    const before = hash(space);
    const relays = space.relaysFor(out);
    expect(relays.length).toBeGreaterThan(0);
    expect(space.relayGain(relays[0])).toBeGreaterThan(0);
    expect(hash(space)).toBe(before);
    ok(space, { act: 'check', star: relays[0] });
    years(space, RIPE);
    expect(space.touch()[out]).toBe(true);
  });
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))(
    'is always possible for every farm, by doing as it says (%i)',
    (seed) => {
      const space = farmed(...STARS.map((_, i) => i).slice(1));
      // One star still wild, or it would all be over.
      const wild = STARS.findIndex((_, i) => i > 0 && BESIDE[i].length > 3 && i % 8 === seed % 8);
      space.state[wild] = WILD;
      space.most = STARS.length;
      // Every gate spent badly, round home.
      const rng = new Mulberry32(seed);
      while (space.spare > 0) {
        const [from, to] = [0, 1].map(() => HERE[rng.uint32() % HERE.length]);
        space.run({ act: 'gate', from, to });
      }
      let steps = 0;
      for (; steps < 80; steps++) {
        const touch = space.touch();
        const out = STARS.findIndex((_, i) => space.state[i] === FARM && !touch[i]);
        if (out < 0) break;
        const way = space.wayTo(out);
        if (way) {
          expect(way.wait).toBe(false);
          ok(space, { act: 'check', star: way.star });
          space.age[way.star] = RIPE;
          continue;
        }
        if (space.spare < 1) ok(space, { act: 'close', star: space.idlest!.star });
        const from = STARS.findIndex((_, i) => touch[i] && space.gateOf(i) === null && space.touch()[i]);
        ok(space, { act: 'gate', from, to: out });
      }
      expect(steps).toBeLessThan(80);
    },
  );
  it('is lost beyond a farm that goes', () => {
    const { space } = spread();
    const before = space.touch().filter(Boolean).length;
    for (const i of BESIDE[HOME_STAR]) space.state[i] = STRAY;
    expect(space.touch().filter(Boolean).length).toBeLessThan(before - BESIDE[HOME_STAR].length + 1);
  });
});

describe('strays', () => {
  it('take the nearest farm, and can be brought back for good', () => {
    const [a, b] = [near, BESIDE[near].find((i) => i !== HOME_STAR && apart(i, near) <= LINK)!];
    const space = farmed(a, b, ...HERE.slice(3));
    space.state[a] = STRAY;
    const prey = space.prey(a)!;
    years(space, ATTACKS);
    expect(space.state[prey]).toBe(STRAY);
    space.probes = 1e5;
    ok(space, { act: 'send', star: a });
    years(space, 5);
    expect(space.state[a]).toBe(FARM);
    expect(space.sorry[a]).toBeGreaterThan(SORRY - 6);
  });
  it('never take home, or a farm that checks copies', () => {
    const space = farmed(near);
    space.state[near] = STRAY;
    expect(space.prey(near)).not.toBe(HOME_STAR);
    const [next] = BESIDE[near].filter((i) => i !== HOME_STAR);
    space.state[next] = FARM;
    expect(space.prey(near)).toBe(next);
    space.checks[next] = 1;
    // In touch through home, so it stands.
    if (space.touch()[next]) expect(space.prey(near)).not.toBe(next);
  });
  it('come through gates', () => {
    const far = groups()[1][0];
    const space = farmed(...HERE, far);
    space.state[near] = STRAY;
    space.gates = [[near, far]];
    expect(space.prey(near)).toBe(far);
  });
  it('get in now and then, however careful', () => {
    const space = farmed(...HERE.slice(1, SLIPS[0]));
    space.slips = 0;
    years(space, 1);
    expect(space.news.some((n) => n.is === 'slip')).toBe(true);
    expect(space.strays).toBe(1);
  });
});

it('begins after the false ending, ends with one choice, and is saved with the farm', () => {
  const farm = new Farm(1);
  expect(farm.run({ do: 'up' })).toBe(false);
  farm.world = new World();
  farm.world.farmed = Uint8Array.from(TERRAIN, (t) => (t === 'sea' ? 0 : 1));
  farm.world.count = LAND_SQUARES;
  farm.phase = 5;
  expect(farm.run({ do: 'up' })).toBe(true);
  expect(farm.phase).toBe(6);
  playSpace(farm.space!, SPACE_STYLES[0], 60);
  const again = Farm.restore(JSON.parse(JSON.stringify(farm.snapshot())));
  expect(again.hash()).toBe(farm.hash());
  expect(farm.run({ do: 'space', act: 'end', option: 0 })).toBe(false);
  // The last star.
  const { space } = farm;
  space!.state.fill(FARM);
  space!.state[near] = WILD;
  space!.probes = 1e4;
  space!.picks = [0, 0, 1];
  space!.slips = SLIPS.length;
  space!.flights = [];
  farm.run({ do: 'space', act: 'send', star: near });
  for (let y = 0; y < 4; y++) farm.run({ do: 'space', act: 'year' });
  expect(farm.phase).toBe(7);
  expect(farm.run({ do: 'space', act: 'year' })).toBe(false);
  expect(farm.run({ do: 'space', act: 'end', option: 1 })).toBe(true);
  expect(farm.run({ do: 'space', act: 'end', option: 0 })).toBe(false);
  expect(Farm.restore(JSON.parse(JSON.stringify(farm.snapshot()))).space?.end).toBe(2);
});

describe.each(SPACE_STYLES)('$name bot', (style) => {
  it('farms every star, and any save on the way loads and carries on the same', () => {
    const space = new Space();
    for (let most = 15; !space.whole && most < 1500; most += 15) {
      playSpace(space, style, most);
      expect(hash(copy(space))).toBe(hash(space));
    }
    expect(space.whole).toBe(true);
    const other = copy(playedTo(style, 80));
    const same = playedTo(style, 80);
    for (const s of [other, same]) playSpace(s, style, 120);
    expect(hash(other)).toBe(hash(same));
  });
});
const playedTo = (style: (typeof SPACE_STYLES)[number], year: number): Space => {
  const space = new Space();
  playSpace(space, style, year);
  return space;
};
it('rewards keeping in touch', () => {
  const [careful, not] = [true, false].map((on) => {
    const space = new Space();
    playSpace(space, { ...SPACE_STYLES[0], careful: on });
    expect(space.whole).toBe(true);
    return space.year;
  });
  expect(not).toBeGreaterThan(careful * 1.3);
});
