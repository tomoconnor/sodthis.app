import type { StateHash } from '@sodthis/sim-core';

/**
 * The sixth phase: the stars. Probes farm them, and each one makes more probes. Copies are checked against home:
 * those too far from it, along the links between farms, begin to drift, and in the end turn into strays.
 */

/** Size of the starfield. The long side is `x`; a phone held upright shows it going down. */
export const FIELD = { x: 36, y: 30 } as const;
/** Farms this near each other are linked, and pass checks and trouble along. */
export const LINK = 6.2;
/** How far a probe can go. */
export const SHOT = 10;
/** How far along the links a check still works. */
const SIGNAL = 8.5;
/** Years for a new farm to make anything, for one out of touch to turn, and between a stray's attacks. */
export const RIPE = 4;
export const TURNS = 12;
export const ATTACKS = 8;
const START = 22;
/** What a probe costs before its journey, and how many farms double the price. */
const BASE = 10;
const DEARER = 9;
/** Probes a farm makes in a year: ordinary, small and red, big and blue. */
const MAKES = [1, 0.5, 2] as const;
export const HOME_STAR = 0;
const HOME_MAKES = 2;
/** Cells a probe crosses in a year. */
const SPEED = 2.4;
/** There are never more strays than this share of your farms. They cannot agree on anything. */
const QUARREL = 1 / 3;
/** A warp gate comes with this many farms. It links any two of them, as if they were side by side. */
export const GATES = [5, 9, 13, 17, 22, 28] as const;
/** At each of these, a copy goes wrong at whichever farm is furthest from a check, in touch or not. */
export const SLIPS = [9, 16, 23, 30] as const;
/** Years that a farm which has been brought back keeps its word, whatever happens. */
export const SORRY = 40;
/** From this many farms, probes can be left to choose for themselves. */
export const ALONE = 12;
/** Probes it may send by itself in one year. */
const ALONE_MOST = 2;

export const KINDS = [
  { name: 'Yellow star', about: 'Makes 1 probe a year.' },
  { name: 'Small red star', about: 'Makes half a probe a year.' },
  { name: 'Big blue star', about: 'Makes 2 probes a year.' },
] as const;

type Row = readonly [x: number, y: number, kind: 0 | 1 | 2, name: string];
// biome-ignore format: one star a line
const TABLE: readonly Row[] = [
  [22.0, 9.0, 0, 'Home'],
  [20.1, 2.6, 0, 'Next Door'],
  [16.8, 7.3, 1, 'Far Paddock'],
  [33.4, 13.6, 0, 'Upper Nowhere'],
  [30.4, 4.5, 2, 'Little Glimmer'],
  [26.0, 5.4, 2, 'Great Glimmer'],
  [19.7, 15.7, 0, 'Nether Void'],
  [27.3, 11.6, 0, 'Much Darkness'],
  [34.9, 4.1, 0, 'Cold Ash'],
  [16.3, 12.0, 0, 'Long Wait'],
  [29.8, 16.2, 1, 'Dimly'],
  [34.8, 8.5, 0, 'Stoke Orbit'],
  [16.0, 1.5, 0, 'Market Nova'],
  [30.5, 9.3, 1, 'Chipping Comet'],
  [24.0, 14.6, 1, "Bishop's Dust"],
  [27.2, 1.6, 1, 'Lower Vacuum'],
  [15.8, 16.1, 0, 'Wold Star'],
  [32.5, 25.1, 2, 'Plum Nebula'],
  [16.4, 28.2, 1, 'Old Light'],
  [26.7, 24.9, 2, 'Barton-in-the-Dark'],
  [16.6, 23.7, 0, 'Quiet Corner'],
  [22.3, 26.7, 0, 'Pity Me'],
  [29.4, 28.6, 0, 'Lost Marble'],
  [34.5, 29.1, 0, 'Hope Under Halo'],
  [25.3, 29.2, 1, 'Outer Bogley'],
  [5.8, 10.4, 0, 'Ember Magna'],
  [6.2, 1.6, 0, 'Ember Parva'],
  [1.0, 10.7, 2, 'Moon Green'],
  [1.5, 6.3, 1, 'Splott'],
  [8.4, 6.5, 0, 'Thirsty Hollow'],
  [1.1, 2.1, 1, 'Frost End'],
  [6.4, 25.5, 0, "Nobody's Hill"],
  [5.1, 20.5, 2, 'Last Orders'],
  [1.4, 23.6, 1, 'Great Snooze'],
  [8.1, 29.2, 0, 'Tiny Bottom'],
  [2.1, 29.3, 1, 'Blink'],
  [1.8, 17.9, 0, "World's Edge"],
  [8.1, 17.9, 0, 'That One'],];
export const STARS = TABLE.map(([x, y, kind, name]) => ({ x, y, kind, name }));
export const apart = (a: number, b: number): number => {
  const [x, y] = [STARS[a].x - STARS[b].x, STARS[a].y - STARS[b].y];
  return Math.sqrt(x * x + y * y);
};
const within = (far: number): readonly (readonly number[])[] =>
  STARS.map((_, a) =>
    STARS.map((__, b) => b)
      .filter((b) => b !== a && apart(a, b) <= far)
      .sort((b, c) => apart(a, b) - apart(a, c) || b - c),
  );
/** For each star, those close enough to be linked, nearest first. */
export const BESIDE = within(LINK);
const IN_SHOT = within(SHOT);

export interface SpaceChoice {
  /** Farms needed before it is put to the player. */
  readonly at: number;
  readonly title: string;
  readonly options: readonly [{ name: string; about: string }, { name: string; about: string }];
}
export const SPACE_CHOICES: readonly SpaceChoice[] = [
  {
    at: 7,
    title: 'The farms want names',
    options: [
      { name: 'Let them choose', about: 'Farms make a third more probes.' },
      { name: 'Give them numbers', about: 'Farms with no signal last twice as long before they go astray.' },
    ],
  },
  {
    at: 15,
    title: 'They have stopped asking',
    options: [
      { name: 'Good', about: 'Every probe costs a quarter less.' },
      { name: 'Ask them to ask', about: 'The signal reaches half as far again.' },
    ],
  },
  {
    at: 25,
    title: 'They have found a quicker way',
    options: [
      { name: 'Use it', about: 'Farms make twice as many probes, but go astray twice as fast.' },
      { name: 'Read it first', about: 'Strays cost half as much to bring back.' },
    ],
  },
];

export type SpaceAct =
  /** A probe to a star that is wild, or has turned. */
  | { act: 'send'; star: number }
  /** Turns a farm over to checking copies, or back to making them. */
  | { act: 'check'; star: number }
  | { act: 'gate'; from: number; to: number }
  /** Takes a gate down, to be used again. */
  | { act: 'close'; star: number }
  /** Lets probes go by themselves, or stops them. */
  | { act: 'alone' }
  | { act: 'choose'; option: 0 | 1 }
  /** The last thing: pick everything, or leave one. */
  | { act: 'end'; option: 0 | 1 }
  | { act: 'year' };

export type SpaceNews =
  | { is: 'farm'; star: number; back: boolean }
  | { is: 'sent'; star: number; alone: boolean }
  /** `from` is the stray that took it, or null if it turned by itself. */
  | { is: 'stray'; star: number; from: number | null }
  /** One that turned although it was in touch, or might have been. */
  | { is: 'slip'; star: number }
  | { is: 'gate' }
  | { is: 'doubt'; star: number }
  | { is: 'choice' }
  | { is: 'whole' };

export interface Flight {
  from: number;
  to: number;
  /** Years to go, and in all. */
  left: number;
  years: number;
}
export interface SpaceSnapshot {
  state: number[];
  age: number[];
  doubt: number[];
  wrath: number[];
  sorry: number[];
  checks: number[];
  slips: number;
  gates: [number, number][];
  flights: Flight[];
  picks: number[];
  probes: number;
  year: number;
  most: number;
  lost: number;
  alone: boolean;
  end: number;
}
export const WILD = 0;
export const FARM = 1;
export const STRAY = 2;
const N = STARS.length;
const blank = (): number[] => Array<number>(N).fill(0);

export class Space {
  state = blank();
  /** Years each has been farmed, up to RIPE. */
  age = blank();
  /** Years out of touch. */
  doubt = blank();
  /** For a stray, years since it last took something. */
  wrath = blank();
  /** Years that one brought back will still keep its word. */
  sorry = blank();
  /** How many of SLIPS have passed. */
  slips = 0;
  /** 1 where copies are checked, not made. */
  checks = blank();
  gates: [number, number][] = [];
  flights: Flight[] = [];
  picks: number[] = [];
  probes = START;
  year = 0;
  /** The most farms there have ever been, which is what gates and choices go by. */
  most = 1;
  /** How many farms have ever turned or been taken. */
  lost = 0;
  alone = false;
  /** 0 until the end, then 1 for everything picked or 2 for one left. */
  end = 0;
  news: SpaceNews[] = [];

  constructor() {
    this.state[HOME_STAR] = FARM;
    this.age[HOME_STAR] = RIPE;
  }

  get count(): number {
    return this.state.reduce((n, s) => n + (s === FARM ? 1 : 0), 0);
  }
  get strays(): number {
    return this.state.reduce((n, s) => n + (s === STRAY ? 1 : 0), 0);
  }
  get whole(): boolean {
    return this.state.every((s) => s === FARM);
  }
  get choice(): SpaceChoice | null {
    const next = SPACE_CHOICES[this.picks.length];
    return next && this.most >= next.at ? next : null;
  }
  picked(choice: number, option: number): boolean {
    return this.picks[choice] === option;
  }
  /** Gates not yet put up. */
  get spare(): number {
    return GATES.filter((n) => this.most >= n).length - this.gates.length;
  }
  gateOf(star: number): number | null {
    const gate = this.gates.find((g) => g.includes(star));
    return gate ? (gate[0] === star ? gate[1] : gate[0]) : null;
  }
  get signal(): number {
    return SIGNAL * (this.picked(1, 1) ? 1.5 : 1);
  }
  /** Years a farm out of touch has before it turns. */
  get turns(): number {
    return TURNS * (this.picked(0, 1) ? 2 : 1) * (this.picked(2, 0) ? 0.5 : 1);
  }
  makes(star: number): number {
    if (this.state[star] !== FARM || this.checks[star] || this.age[star] < RIPE) return 0;
    const each = star === HOME_STAR ? HOME_MAKES : MAKES[STARS[star].kind];
    return each * (this.picked(0, 0) ? 1.333 : 1) * (this.picked(2, 0) ? 2 : 1);
  }
  get income(): number {
    return STARS.reduce((n, _, i) => n + this.makes(i), 0);
  }

  /**
   * How far each farm is from the nearest check, along links and through gates. Home checks, and so does any farm
   * turned over to it that is itself in touch. `also` is a star to count as farmed, to see how it would be.
   */
  far(also = -1, gate: readonly [number, number] | null = null): number[] {
    const far = Array<number>(N).fill(Number.POSITIVE_INFINITY);
    const done = Array<boolean>(N).fill(false);
    const mine = (i: number): boolean => this.state[i] === FARM || i === also;
    far[HOME_STAR] = 0;
    const { signal } = this;
    for (;;) {
      let at = -1;
      for (let i = 0; i < N; i++) if (!done[i] && far[i] <= signal && (at < 0 || far[i] < far[at])) at = i;
      if (at < 0) return far;
      done[at] = true;
      const from = this.checks[at] && this.state[at] === FARM && this.age[at] >= RIPE ? 0 : far[at];
      const next = (to: number, d: number): void => {
        if (mine(to) && !done[to] && from + d < far[to]) far[to] = from + d;
      };
      for (const to of BESIDE[at]) next(to, apart(at, to));
      const through = this.gateOf(at);
      if (through !== null) next(through, 0);
      if (gate?.includes(at)) next(gate[0] === at ? gate[1] : gate[0], 0);
    }
  }
  /** Which farms are in touch. */
  touch(also = -1, gate: readonly [number, number] | null = null): boolean[] {
    const { signal } = this;
    return this.far(also, gate).map((d) => d <= signal);
  }

  /** How many more farms would have signal with this one as a relay, once it is running. */
  relayGain(star: number): number {
    if (star === HOME_STAR || this.state[star] !== FARM || this.checks[star]) return 0;
    const before = this.touch();
    if (!before[star]) return 0;
    return this.asRelay(star).filter((on, i) => on && !before[i]).length;
  }
  /** Farms that would give this one signal, as relays. */
  relaysFor(star: number): number[] {
    const touch = this.touch();
    if (this.state[star] !== FARM || touch[star]) return [];
    return STARS.map((_, i) => i).filter(
      (i) => i !== HOME_STAR && touch[i] && this.state[i] === FARM && !this.checks[i] && this.asRelay(i)[star],
    );
  }
  /**
   * What would bring signal nearer to a farm along the links: the farm to make a relay, or the relay to wait for.
   * Null if it is cut off, so that only a gate would do.
   */
  wayTo(star: number): { star: number; wait: boolean } | null {
    const touch = this.touch();
    if (this.state[star] !== FARM || touch[star]) return null;
    // Outwards from the farm, to the first one that has signal. Its neighbour is near enough to hear it as a relay.
    const seen = new Set([star]);
    for (const i of seen) {
      if (touch[i]) return i === HOME_STAR ? null : { star: i, wait: this.checks[i] === 1 };
      const through = this.gateOf(i);
      for (const n of through === null ? BESIDE[i] : [through, ...BESIDE[i]]) if (this.state[n] === FARM) seen.add(n);
    }
    return null;
  }
  /** How many farms are joined to home at all, so that relays could bring them signal. */
  private get joined(): number {
    const seen = new Set([HOME_STAR]);
    for (const i of seen) {
      const through = this.gateOf(i);
      for (const n of through === null ? BESIDE[i] : [through, ...BESIDE[i]]) if (this.state[n] === FARM) seen.add(n);
    }
    return seen.size;
  }
  /**
   * The gate that would be missed least, by one of its ends, and how many farms would lose signal without it. One that
   * relays could stand in for goes before the only way to somewhere, or gates would be moved back and forth for ever.
   */
  get idlest(): { star: number; loses: number } | null {
    const had = this.touch().filter(Boolean).length;
    const all = this.joined;
    const { gates } = this;
    let best: { star: number; loses: number; cuts: number } | null = null;
    for (const gate of gates) {
      this.gates = gates.filter((g) => g !== gate);
      const loses = had - this.touch().filter(Boolean).length;
      const cuts = all - this.joined;
      if (!best || cuts < best.cuts || (cuts === best.cuts && loses < best.loses))
        best = { star: gate[0], loses, cuts };
    }
    this.gates = gates;
    return best && { star: best.star, loses: best.loses };
  }
  /** Who would have signal if a farm were a relay. Nothing is changed. */
  private asRelay(star: number): boolean[] {
    const [check, age] = [this.checks[star], this.age[star]];
    this.checks[star] = 1;
    this.age[star] = RIPE;
    const touch = this.touch();
    this.checks[star] = check;
    this.age[star] = age;
    return touch;
  }

  /** The nearest farm a probe could go from. */
  from(star: number): number | null {
    return IN_SHOT[star].find((i) => this.state[i] === FARM) ?? null;
  }
  cost(star: number): number {
    const from = this.from(star);
    if (from === null) return Number.POSITIVE_INFINITY;
    const d = apart(from, star);
    // Past the end of the links, it has to carry everything with it.
    const way = BASE + d + Math.max(0, d - LINK) * 5;
    const cheap = (this.picked(1, 0) ? 0.75 : 1) * (this.state[star] === STRAY ? (this.picked(2, 1) ? 0.6 : 1.2) : 1);
    return Math.ceil(way * (1 + this.count / DEARER) * cheap);
  }
  going(star: number): boolean {
    return this.flights.some((f) => f.to === star);
  }
  /** What a stray will take next, if there is anything it can. Through a gate, if it has one. */
  prey(star: number, touch = this.touch()): number | null {
    if (this.state[star] !== STRAY) return null;
    const can = (i: number): boolean =>
      i !== HOME_STAR &&
      this.state[i] !== STRAY &&
      this.sorry[i] === 0 &&
      !(this.checks[i] && this.state[i] === FARM && touch[i]);
    const through = this.gateOf(star);
    if (through !== null && can(through)) return through;
    return BESIDE[star].find((i) => can(i) && this.state[i] === FARM) ?? BESIDE[star].find((i) => can(i)) ?? null;
  }

  refusal(a: SpaceAct): string | null {
    if (a.act === 'end')
      return this.whole && this.end === 0 && (a.option === 0 || a.option === 1) ? null : 'It is not over yet.';
    if (this.whole) return 'Everything is farm.';
    if (a.act === 'year') return this.choice ? 'There is something to decide first.' : null;
    if (a.act === 'choose')
      return this.choice && (a.option === 0 || a.option === 1) ? null : 'There is nothing to decide.';
    if (a.act === 'alone') return this.most >= ALONE ? null : 'They are not ready.';
    if (a.act === 'gate') {
      if (!STARS[a.from] || !STARS[a.to] || a.from === a.to) return 'A gate needs two ends.';
      if (this.spare < 1) return 'There is no gate to put up.';
      if (this.state[a.from] !== FARM || this.state[a.to] !== FARM) return 'Both ends must be farms.';
      return this.gateOf(a.from) !== null || this.gateOf(a.to) !== null ? 'There is a gate there already.' : null;
    }
    if (!STARS[a.star]) return 'There is nothing there.';
    if (a.act === 'close') return this.gateOf(a.star) === null ? 'There is no gate there.' : null;
    if (a.act === 'check') {
      if (a.star === HOME_STAR) return 'The signal comes from home already.';
      return this.state[a.star] === FARM ? null : 'That is not a farm.';
    }
    if (this.state[a.star] === FARM) return 'That is farmed.';
    if (this.going(a.star)) return 'A probe is on its way.';
    if (this.from(a.star) === null) return 'Too far away for now.';
    const cost = this.cost(a.star);
    return this.probes < cost ? `Needs ${cost} probes.` : null;
  }

  run(a: SpaceAct): boolean {
    if (this.refusal(a)) return false;
    switch (a.act) {
      case 'send':
        this.launch(a.star, false);
        break;
      case 'check':
        this.checks[a.star] = 1 - this.checks[a.star];
        // Changing over takes as long as starting.
        this.age[a.star] = 0;
        break;
      case 'gate':
        this.gates.push([a.from, a.to]);
        break;
      case 'close':
        this.gates = this.gates.filter((g) => !g.includes(a.star));
        break;
      case 'alone':
        this.alone = !this.alone;
        break;
      case 'choose':
        this.picks.push(a.option);
        this.news.push({ is: 'choice' });
        break;
      case 'end':
        this.end = a.option + 1;
        break;
      case 'year':
        this.pass();
        break;
    }
    return true;
  }

  private launch(star: number, alone: boolean): void {
    const from = this.from(star);
    if (from === null) return;
    this.probes -= this.cost(star);
    const years = Math.max(1, Math.ceil(apart(from, star) / SPEED));
    this.flights.push({ from, to: star, left: years, years });
    this.news.push({ is: 'sent', star, alone });
  }
  private pass(): void {
    this.year++;
    for (const f of this.flights) f.left--;
    for (const { to } of this.flights.filter((f) => f.left <= 0)) {
      const back = this.state[to] === STRAY;
      this.news.push({ is: 'farm', star: to, back });
      this.sorry[to] = back ? SORRY : 0;
      this.state[to] = FARM;
      this.age[to] = this.doubt[to] = this.wrath[to] = this.checks[to] = 0;
    }
    this.flights = this.flights.filter((f) => f.left > 0);
    this.probes += this.income;
    const touch = this.touch();
    for (let i = 0; i < N; i++) {
      if (this.state[i] !== FARM) continue;
      if (this.age[i] < RIPE) this.age[i]++;
      if (this.sorry[i] > 0) {
        this.sorry[i]--;
        continue;
      }
      if (touch[i]) {
        this.doubt[i] = Math.max(0, this.doubt[i] - 2);
        continue;
      }
      if (this.doubt[i] === 0) this.news.push({ is: 'doubt', star: i });
      if (this.doubt[i] + 1 < this.turns) this.doubt[i]++;
      else if (this.room) this.turn(i, null);
    }
    for (let i = 0; i < N; i++) {
      if (this.state[i] !== STRAY) continue;
      if (this.wrath[i] + 1 < ATTACKS) this.wrath[i]++;
      else {
        const to = this.prey(i, touch);
        if (to === null || !this.room) continue;
        this.wrath[i] = 0;
        this.turn(to, i);
      }
    }
    const { count } = this;
    if (this.slips < SLIPS.length && count >= SLIPS[this.slips]) {
      this.slips++;
      this.slip();
    }
    for (const n of GATES) if (this.most < n && count >= n) this.news.push({ is: 'gate' });
    this.most = Math.max(this.most, count);
    if (this.alone) this.stray();
    if (this.whole) this.news.push({ is: 'whole' });
  }
  private slip(): void {
    const far = this.far();
    let worst = -1;
    for (let i = 0; i < N; i++)
      if (i !== HOME_STAR && this.state[i] === FARM && !this.checks[i] && !this.sorry[i])
        if (worst < 0 || far[i] > far[worst]) worst = i;
    if (worst < 0) return;
    this.turn(worst, null, true);
  }
  /** Whether there can be one more stray. */
  private get room(): boolean {
    return this.strays < this.count * QUARREL;
  }
  private turn(star: number, from: number | null, slip = false): void {
    if (this.state[star] === FARM) this.lost++;
    this.state[star] = STRAY;
    this.age[star] = this.doubt[star] = this.wrath[star] = this.checks[star] = this.sorry[star] = 0;
    this.news.push(slip ? { is: 'slip', star } : { is: 'stray', star, from });
  }
  /** Probes choosing for themselves: whatever is cheapest, in touch or not. */
  private stray(): void {
    for (let n = 0; n < ALONE_MOST; n++) {
      let best = -1;
      for (let i = 0; i < N; i++)
        if (!this.refusal({ act: 'send', star: i }) && (best < 0 || this.cost(i) < this.cost(best))) best = i;
      if (best < 0) return;
      this.launch(best, true);
    }
  }

  snapshot(): SpaceSnapshot {
    const { state, age, doubt, wrath, checks, picks, probes, year, most, lost, alone, end } = this;
    return {
      state: [...state],
      age: [...age],
      doubt: [...doubt],
      wrath: [...wrath],
      sorry: [...this.sorry],
      slips: this.slips,
      checks: [...checks],
      gates: this.gates.map(([a, b]) => [a, b]),
      flights: this.flights.map((f) => ({ ...f })),
      picks: [...picks],
      ...{ probes, year, most, lost, alone, end },
    };
  }
  static restore(s: SpaceSnapshot): Space {
    const space = new Space();
    const check = (ok: boolean): void => {
      if (!ok) throw new Error('Bad save');
    };
    const whole = (n: unknown, most: number): number => {
      check(Number.isInteger(n) && (n as number) >= 0 && (n as number) <= most);
      return n as number;
    };
    const list = (v: number[], length: number, most: number): number[] => {
      check(Array.isArray(v) && (length < 0 || v.length === length));
      return v.map((n) => whole(n, most));
    };
    space.state = list(s.state, N, STRAY);
    check(space.state[HOME_STAR] === FARM);
    space.age = list(s.age, N, RIPE);
    space.doubt = list(s.doubt, N, TURNS * 2);
    space.wrath = list(s.wrath, N, ATTACKS);
    space.sorry = list(s.sorry, N, SORRY);
    space.slips = whole(s.slips, SLIPS.length);
    space.checks = list(s.checks, N, 1);
    space.picks = list(s.picks, -1, 1);
    check(space.picks.length <= SPACE_CHOICES.length);
    space.most = whole(s.most, N);
    space.gates = s.gates.map((g) => {
      const [a, b] = list(g, 2, N - 1);
      return [a, b];
    });
    check(space.spare >= 0 && new Set(space.gates.flat()).size === space.gates.length * 2);
    space.flights = s.flights.map((f) => ({
      from: whole(f.from, N - 1),
      to: whole(f.to, N - 1),
      left: whole(f.left, 100),
      years: whole(f.years, 100),
    }));
    check(Number.isFinite(s.probes) && s.probes >= 0);
    space.probes = s.probes;
    space.year = whole(s.year, 1e9);
    space.lost = whole(s.lost, 1e9);
    space.alone = s.alone === true;
    space.end = whole(s.end, 2);
    return space;
  }
  hash(h: StateHash): void {
    const { state, age, doubt, wrath, checks, picks } = this;
    for (const a of [state, age, doubt, wrath, checks, picks, this.sorry, this.gates.flat()])
      h.numbers([a.length, ...a]);
    for (const f of this.flights) h.numbers([f.from, f.to, f.left, f.years]);
    h.numbers([this.slips, this.probes, this.year, this.most, this.lost, Number(this.alone), this.end]);
  }
}
