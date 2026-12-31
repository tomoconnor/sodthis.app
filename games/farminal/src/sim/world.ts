import type { StateHash } from '@sodthis/sim-core';

/** The fourth phase: the farm is one square of the world, and crews turn the rest into more of it. */

/** The world is this many squares each way, in blocks that crews are sent to. */
export const WORLD = 30;
export const BLOCK = 5;
export const BLOCKS = 36;
const SQUARES = WORLD * WORLD;
/** The square that is the farm. */
export const HOME_SQUARE = 15 * WORLD + 15;
const HOME_BLOCK = blockOf(HOME_SQUARE);

export const LANDS = ['plain', 'river', 'hill', 'desert', 'sea'] as const;
export type Land = (typeof LANDS)[number];
interface LandStats {
  readonly name: string;
  readonly about: string;
  /** Work to turn one square into farm. */
  readonly work: number;
  /** Millions of dollars, and lorries of fertiliser. */
  readonly costs: number;
  readonly feed: number;
  /** What a finished square gives a month, whatever it is used for. */
  readonly gives: number;
}
export const LANDFORM: Record<Land, LandStats> = {
  plain: { name: 'Plains', about: 'Easy going.', work: 10, costs: 2, feed: 0, gives: 1 },
  river: { name: 'River', about: 'Twice as quick to farm, and gives more.', work: 5, costs: 3, feed: 0, gives: 1.6 },
  hill: { name: 'Hills', about: 'Slow to farm, and gives less.', work: 24, costs: 3, feed: 0, gives: 0.7 },
  desert: { name: 'Desert', about: 'Each square needs 4 fertiliser.', work: 12, costs: 2, feed: 4, gives: 0.8 },
  sea: { name: 'Sea', about: '', work: 0, costs: 0, feed: 0, gives: 0 },
};

/** The squares the river crosses, from and to, for each row. The drawn river follows the same course. */
export const RIVER: readonly (readonly [number, number])[] = [
  [19, 19],
  [18, 19],
  [17, 18],
  [16, 17],
  [14, 16],
  [12, 14],
  [11, 12],
  [10, 11],
  [9, 10],
  [9, 9],
  [9, 10],
  [10, 12],
  [12, 13],
  [13, 14],
  [14, 14],
  [14, 14],
  [14, 14],
  [14, 15],
  [15, 17],
  [17, 19],
  [19, 19],
  [19, 19],
  [19, 19],
  [17, 19],
  [16, 17],
  [14, 16],
  [12, 14],
  [11, 12],
  [10, 11],
  [9, 10],
];

/** Round patches: across, down, and how far. */
const HILLS = [
  [23, 5, 5],
  [27, 11, 3],
  [4, 22, 4],
  [9, 26, 3],
  [6, 3, 2],
] as const;
const DESERTS = [
  [4, 9, 5],
  [8, 13, 2],
  [24, 24, 5],
  [28, 18, 2],
] as const;

/** What each square is. */
export const TERRAIN: readonly Land[] = Array.from({ length: SQUARES }, (_, i) => {
  const x = i % WORLD;
  const y = (i - x) / WORLD;
  // The coast cuts off the corners.
  if (Math.abs(2 * x + 1 - WORLD) + Math.abs(2 * y + 1 - WORLD) > 54) return 'sea';
  if (x >= RIVER[y][0] && x <= RIVER[y][1]) return 'river';
  const inside = ([cx, cy, r]: readonly [number, number, number]): boolean =>
    (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r + r;
  return HILLS.some(inside) ? 'hill' : DESERTS.some(inside) ? 'desert' : 'plain';
});
export const LAND_SQUARES = TERRAIN.filter((t) => t !== 'sea').length;
export function blockOf(square: number): number {
  const x = square % WORLD;
  return Math.floor((square - x) / WORLD / BLOCK) * (WORLD / BLOCK) + Math.floor(x / BLOCK);
}
/** The squares of each block that are not sea. */
export const BLOCK_SQUARES: readonly (readonly number[])[] = Array.from({ length: BLOCKS }, (_, b) =>
  TERRAIN.map((_, i) => i).filter((i) => TERRAIN[i] !== 'sea' && blockOf(i) === b),
);
export const besideBlock = (b: number): number[] => {
  const across = WORLD / BLOCK;
  return [b % across > 0 ? b - 1 : -1, b % across < across - 1 ? b + 1 : -1, b - across, b + across].filter(
    (n) => n >= 0 && n < BLOCKS,
  );
};

/** Blocks where people already live, and what they want for it. */
export const TOWNS: ReadonlyMap<number, { readonly name: string; readonly price: number }> = new Map([
  [22, { name: 'Nether Wallop', price: 120 }],
  [8, { name: 'Little Snoring', price: 180 }],
  [26, { name: 'Upper Slaughter', price: 260 }],
  [10, { name: 'Great Fryup', price: 420 }],
  [31, { name: 'Matching Tye', price: 600 }],
]);

/** What a block does once it is farmed. */
export const USES = ['food', 'feed', 'machines'] as const;
export type Use = (typeof USES)[number];
export const USE: Record<Use, { readonly name: string; readonly about: string }> = {
  food: { name: 'Food', about: 'Sells for money.' },
  feed: { name: 'Fertiliser', about: 'Deserts need it.' },
  machines: { name: 'Machines', about: 'Every crew works faster.' },
};

/** The bank's opening offer. */
const START = 80;
/** What each crew after the first costs. */
export const CREW_PRICES = [40, 90, 200, 420, 850] as const;
const CREW_WORK = 5;
/** This many squares' worth of machines doubles the pace. */
const MACHINES_DOUBLE = 90;
/** Food beyond this many squares' worth sells for a third. */
export const HUNGER = 170;
/** What one square's worth sells for, in millions, and the lorries it fills. */
const PAYS = 0.27;
/** The farm itself always pays this, so that nobody can be stuck. */
const ALWAYS = 3;
const FILLS = 0.22;
/** Land costs its price again for every so many squares farmed. */
const DEARER = 110;
/** And faster than that once there is not much left. */
const DEAREST = 100_000;
/** Months a block stands idle when its use is changed. */
const REST = 4;

/** Blight starts when this many squares are farmed, in the biggest run of blocks used for the same thing. */
export const OUTBREAKS = [100, 200, 320, 450, 580, 710] as const;
/** Months until it spreads to neighbours used for the same thing, and until it dies out by itself, taking half the block with it. */
export const SPREADS = 5;
export const DIES = 11;
/** How many places each outbreak starts in. */
const STARTS = [1, 1, 2, 2, 3, 3] as const;
/** Months a crew takes to burn it out, and months before it can come back. */
export const BURNS = 4;
const SAFE = 30;
/** Fewer squares than this are not worth its while. */
const CATCHES = 10;

/** Towns still there at each of these put their prices up together. */
export const UNION = [150, 300, 450, 600] as const;
const UNION_RAISE = 0.5;
/** This many or more hold out together, even with farm on every side. */
export const UNITED = 3;

/** One of two, at each stage. Neither can be had later. */
export interface Choice {
  /** Offered at this many squares. */
  readonly at: number;
  readonly title: string;
  readonly options: readonly [
    { readonly name: string; readonly about: string },
    { readonly name: string; readonly about: string },
  ];
}
export const CHOICES: readonly Choice[] = [
  {
    at: 40,
    title: 'People have noticed',
    options: [
      { name: 'Give everyone a job', about: 'Crews work a third faster.' },
      { name: 'Give everyone a loaf', about: 'Food pays half as much again.' },
    ],
  },
  {
    at: 130,
    title: 'Some of it is in the way',
    options: [
      { name: 'Flatten the hills', about: 'Hills are farmed as quickly as plains.' },
      { name: 'Bottle the rain', about: 'Deserts need only half the fertiliser.' },
    ],
  },
  {
    at: 280,
    title: 'The maps are out of date',
    options: [
      { name: 'Print new maps', about: 'One more crew, for nothing.' },
      { name: 'Stop printing maps', about: 'Every square costs half.' },
    ],
  },
  {
    at: 470,
    title: 'Winter is inefficient',
    options: [
      { name: 'Cancel winter', about: 'All land gives half as much again.' },
      { name: 'Cancel weekends', about: 'Crews work a third faster.' },
    ],
  },
  {
    at: 690,
    title: 'There is not much left',
    options: [
      { name: 'Finish quickly', about: 'Crews work twice as fast.' },
      { name: 'Finish quietly', about: 'Towns sell for nothing.' },
    ],
  },
];

export type WorldAct =
  /** Adds a block to the end of the list, or takes it off. Crews work on the first ones they can reach. */
  | { act: 'send'; block: number }
  | { act: 'use'; block: number; use: Use }
  | { act: 'town'; block: number }
  /** Sends a crew to burn out blight, or calls it back. */
  | { act: 'burn'; block: number }
  | { act: 'crew' }
  | { act: 'choose'; option: 0 | 1 }
  | { act: 'month' };

/** For drawing and sound only. */
export type WorldNews =
  | { is: 'square'; at: number }
  | { is: 'block'; block: number }
  | { is: 'town'; block: number; bought: boolean }
  | { is: 'crew' }
  | { is: 'choice'; option: number; choice: number }
  /** `from` is the block it spread from, or null for a new outbreak. */
  | { is: 'blight'; block: number; from: number | null }
  | { is: 'burnt'; block: number }
  /** It ran its course, and this many squares went back to the wild. */
  | { is: 'over'; block: number; lost: number }
  /** An outbreak found no two neighbours alike. */
  | { is: 'spared' }
  | { is: 'union' }
  | { is: 'whole' };

export interface WorldSnapshot {
  farmed: number[];
  uses: number[];
  rest: number[];
  /** 1 where people still live. */
  towns: number[];
  list: number[];
  done: number[];
  picks: number[];
  crews: number;
  money: number;
  feed: number;
  month: number;
  blight: number[];
  burnt: number[];
  safe: number[];
  burning: number[];
  outbreaks: number;
  raises: number;
}

export class World {
  farmed = new Uint8Array(SQUARES);
  /** For each block: its use, months of rest left, whether a town is there, and work done on the next square. */
  uses: number[] = Array<number>(BLOCKS).fill(0);
  rest: number[] = Array<number>(BLOCKS).fill(0);
  towns: number[] = Array.from({ length: BLOCKS }, (_, b) => (TOWNS.has(b) ? 1 : 0));
  done: number[] = Array<number>(BLOCKS).fill(0);
  /** Where crews are to go, in order. */
  list: number[] = [HOME_BLOCK];
  /** Which option was taken at each choice so far. */
  picks: number[] = [];
  crews = 1;
  /** Millions of dollars, and lorries of fertiliser. */
  money = START;
  feed = 0;
  month = 0;
  /** For each block: months of blight, months of burning, and months until it can catch it again. */
  blight: number[] = Array<number>(BLOCKS).fill(0);
  burnt: number[] = Array<number>(BLOCKS).fill(0);
  safe: number[] = Array<number>(BLOCKS).fill(0);
  /** Blocks a crew has been sent to burn. They come before anything else. */
  burning: number[] = [];
  /** How many of OUTBREAKS and UNION have passed. */
  outbreaks = 0;
  raises = 0;
  news: WorldNews[] = [];

  constructor() {
    this.farmed[HOME_SQUARE] = 1;
  }

  /** Squares farmed so far. */
  count = 1;
  get whole(): boolean {
    return this.count === LAND_SQUARES;
  }
  countIn(block: number): number {
    return BLOCK_SQUARES[block].reduce((n, i) => n + this.farmed[i], 0);
  }
  finished(block: number): boolean {
    return this.countIn(block) === BLOCK_SQUARES[block].length;
  }
  private picked(choice: number, option: number): boolean {
    return this.picks[choice] === option;
  }
  /** The choice waiting to be made, if any. */
  get choice(): Choice | null {
    const next = CHOICES[this.picks.length];
    return next && this.count >= next.at ? next : null;
  }

  /** What all the blocks of one use give a month, in squares' worth. */
  yieldOf(use: Use): number {
    const u = USES.indexOf(use);
    let sum = 0;
    for (let i = 0; i < SQUARES; i++) {
      const b = blockOf(i);
      if (this.farmed[i] && this.uses[b] === u && this.rest[b] === 0 && this.blight[b] === 0)
        sum += LANDFORM[TERRAIN[i]].gives;
    }
    return sum * (this.picked(3, 0) ? 1.5 : 1);
  }
  get income(): number {
    const food = this.yieldOf('food');
    const sold = Math.min(food, HUNGER) + Math.max(0, food - HUNGER) / 3;
    return ALWAYS + PAYS * sold * (this.picked(0, 1) ? 1.5 : 1);
  }
  get made(): number {
    return FILLS * this.yieldOf('feed');
  }
  /** Work one crew does a month. */
  get pace(): number {
    let pace = CREW_WORK * (1 + this.yieldOf('machines') / MACHINES_DOUBLE);
    if (this.picked(0, 0)) pace *= 1.333;
    if (this.picked(3, 1)) pace *= 1.333;
    if (this.picked(4, 0)) pace *= 2;
    return pace;
  }
  costOf(land: Land): { work: number; money: number; feed: number } {
    const { work, costs, feed } = LANDFORM[land];
    return {
      work: land === 'hill' && this.picked(1, 0) ? LANDFORM.plain.work : work,
      money: costs * (1 + this.count / DEARER + (this.count * this.count) / DEAREST) * (this.picked(2, 1) ? 0.5 : 1),
      feed: this.picked(1, 1) ? feed / 2 : feed,
    };
  }
  townPrice(block: number): number {
    return this.picked(4, 1) ? 0 : Math.round((TOWNS.get(block)?.price ?? 0) * (1 + UNION_RAISE * this.raises));
  }
  get townsLeft(): number {
    return this.towns.reduce((n, t) => n + t, 0);
  }
  /** Whether the towns are holding out together. */
  get united(): boolean {
    return this.raises > 0 && this.townsLeft >= UNITED;
  }
  /** The neighbours a block would give blight to. */
  threatens(block: number): number[] {
    return besideBlock(block).filter(
      (b) =>
        this.uses[b] === this.uses[block] &&
        this.blight[b] === 0 &&
        this.safe[b] === 0 &&
        this.countIn(b) >= Math.min(CATCHES, BLOCK_SQUARES[b].length),
    );
  }

  /** The next square to be farmed in a block: the easiest that touches the farm. */
  next(block: number): number | null {
    let best: number | null = null;
    let least = 0;
    for (const i of BLOCK_SQUARES[block]) {
      if (this.farmed[i]) continue;
      const x = i % WORLD;
      const near =
        (x > 0 && this.farmed[i - 1]) ||
        (x < WORLD - 1 && this.farmed[i + 1]) ||
        this.farmed[i - WORLD] ||
        this.farmed[i + WORLD];
      if (!near) continue;
      const { work } = this.costOf(TERRAIN[i]);
      if (best === null || work < least) {
        best = i;
        least = work;
      }
    }
    return best;
  }
  /** The blocks that have a crew now. */
  get working(): number[] {
    const out: number[] = [];
    for (const b of this.list) {
      if (out.length >= this.crews - Math.min(this.crews, this.burning.length)) break;
      if (!this.towns[b] && this.next(b) !== null) out.push(b);
    }
    return out;
  }
  /** Crews with no block of their own. They help the others, at half the pace. */
  get spare(): number {
    return Math.max(0, this.crews - this.burning.length - this.working.length);
  }
  /** What a crew there is waiting for. */
  short(block: number): 'money' | 'feed' | null {
    const at = this.next(block);
    if (at === null) return null;
    const { money, feed } = this.costOf(TERRAIN[at]);
    return this.money < money ? 'money' : this.feed < feed ? 'feed' : null;
  }

  /** Why not, in words for the player, or null. */
  refusal(a: WorldAct): string | null {
    if (a.act === 'month') return this.choice ? 'There is something to decide first.' : null;
    if (a.act === 'choose')
      return this.choice && (a.option === 0 || a.option === 1) ? null : 'There is nothing to decide.';
    if (a.act === 'crew') {
      const price = CREW_PRICES[this.bought];
      if (price === undefined) return 'There is nobody left to hire.';
      return this.money < price ? `Needs $${price}m.` : null;
    }
    if (!BLOCK_SQUARES[a.block]?.length) return 'There is nothing there.';
    if (a.act === 'use') {
      if (!USES.includes(a.use)) return 'It cannot be used for that.';
      return this.uses[a.block] === USES.indexOf(a.use) ? 'It does that already.' : null;
    }
    if (a.act === 'town') {
      if (!this.towns[a.block]) return 'Nobody lives there.';
      const price = this.townPrice(a.block);
      return this.money < price ? `Needs $${price}m.` : null;
    }
    if (a.act === 'burn') {
      if (this.burning.includes(a.block)) return null;
      if (this.blight[a.block] === 0) return 'There is no blight there.';
      return this.burning.length >= this.crews ? 'Every crew is burning something.' : null;
    }
    if (this.list.includes(a.block)) return null;
    if (this.finished(a.block)) return 'That is all farmed.';
    return this.towns[a.block] ? 'People live there.' : null;
  }
  /** Crews paid for, leaving out any that came free. */
  get bought(): number {
    return this.crews - 1 - (this.picked(2, 0) ? 1 : 0);
  }

  run(a: WorldAct): boolean {
    if (this.refusal(a)) return false;
    switch (a.act) {
      case 'send':
        if (this.list.includes(a.block)) this.list.splice(this.list.indexOf(a.block), 1);
        else this.list.push(a.block);
        break;
      case 'use':
        this.uses[a.block] = USES.indexOf(a.use);
        // Nothing to clear away where nothing has been grown.
        if (this.countIn(a.block) > 1) this.rest[a.block] = REST;
        break;
      case 'burn':
        if (this.burning.includes(a.block)) this.burning.splice(this.burning.indexOf(a.block), 1);
        else this.burning.push(a.block);
        break;
      case 'town':
        this.money -= this.townPrice(a.block);
        this.empty(a.block, true);
        break;
      case 'crew':
        this.money -= CREW_PRICES[this.bought];
        this.crews++;
        this.news.push({ is: 'crew' });
        break;
      case 'choose':
        this.news.push({ is: 'choice', choice: this.picks.length, option: a.option });
        this.picks.push(a.option);
        if (this.picks.length === 3 && a.option === 0) this.crews++;
        break;
      case 'month':
        this.pass();
        break;
    }
    return true;
  }
  private empty(block: number, bought: boolean): void {
    this.towns[block] = 0;
    if (!this.list.includes(block)) this.list.push(block);
    this.news.push({ is: 'town', block, bought });
  }

  private pass(): void {
    this.month++;
    this.money += this.income;
    this.feed += this.made;
    for (let b = 0; b < BLOCKS; b++) if (this.rest[b] > 0) this.rest[b]--;
    this.sicken();
    const working = this.working;
    const pace = this.pace * (1 + (working.length > 0 ? this.spare / working.length / 2 : 0));
    for (const block of working) {
      let work = pace;
      for (let at = this.next(block); at !== null; at = this.next(block)) {
        const costs = this.costOf(TERRAIN[at]);
        // Paid for when the digging starts, so a crew never stops half way through a square.
        if (this.done[block] === 0) {
          if (this.money < costs.money || this.feed < costs.feed) break;
          this.money -= costs.money;
          this.feed -= costs.feed;
        }
        const step = Math.min(work, costs.work - this.done[block]);
        work -= step;
        this.done[block] += step;
        if (this.done[block] < costs.work) break;
        this.done[block] = 0;
        this.farmed[at] = 1;
        this.count++;
        this.news.push({ is: 'square', at });
      }
      if (this.finished(block)) {
        this.list.splice(this.list.indexOf(block), 1);
        this.news.push({ is: 'block', block });
        if (this.whole) this.news.push({ is: 'whole' });
      }
    }
    if (this.raises < UNION.length && this.count >= UNION[this.raises]) {
      this.raises++;
      if (this.townsLeft > 0) this.news.push({ is: 'union' });
    }
    // With farm on every side, there is nowhere left to buy milk.
    for (const [block] of TOWNS)
      if (this.towns[block] && !this.united && besideBlock(block).every((b) => this.finished(b)))
        this.empty(block, false);
  }

  /** Blight: burning, then spreading, then any new outbreak. */
  private sicken(): void {
    for (const b of [...this.burning]) {
      this.burnt[b]++;
      if (this.burnt[b] >= BURNS) this.cure(b, true);
    }
    for (let b = 0; b < BLOCKS; b++) if (this.safe[b] > 0) this.safe[b]--;
    const spread: [number, number][] = [];
    for (let b = 0; b < BLOCKS; b++) {
      if (this.blight[b] === 0) continue;
      this.blight[b]++;
      if (this.blight[b] === SPREADS + 1) for (const to of this.threatens(b)) spread.push([to, b]);
      else if (this.blight[b] > DIES) this.cure(b, false);
    }
    for (const [to, from] of spread) if (this.blight[to] === 0) this.catch(to, from);
    if (this.outbreaks < OUTBREAKS.length && this.count >= OUTBREAKS[this.outbreaks]) {
      const starts = STARTS[this.outbreaks++];
      for (let n = 0; n < starts; n++) {
        const at = this.weakest();
        if (at !== null) this.catch(at, null);
        else if (n === 0) this.news.push({ is: 'spared' });
      }
    }
  }
  private catch(block: number, from: number | null): void {
    this.blight[block] = 1;
    this.burnt[block] = 0;
    this.news.push({ is: 'blight', block, from });
  }
  private cure(block: number, burnt: boolean): void {
    this.blight[block] = this.burnt[block] = 0;
    this.safe[block] = SAFE;
    if (burnt) this.rest[block] = REST;
    if (this.burning.includes(block)) this.burning.splice(this.burning.indexOf(block), 1);
    if (burnt) {
      this.news.push({ is: 'burnt', block });
      return;
    }
    let lost = 0;
    BLOCK_SQUARES[block].forEach((i, n) => {
      if (n % 2 === 0 || !this.farmed[i] || i === HOME_SQUARE) return;
      this.farmed[i] = 0;
      this.count--;
      lost++;
    });
    this.done[block] = 0;
    // To be farmed again, before anywhere new.
    if (!this.list.includes(block)) this.list.unshift(block);
    this.news.push({ is: 'over', block, lost });
  }
  /** Where blight would do most harm: in the biggest run of blocks used for one thing. Null if no two alike touch. */
  private weakest(): number | null {
    let best: number | null = null;
    let most = 0;
    for (let b = 0; b < BLOCKS; b++) {
      if (this.blight[b] || this.safe[b] || this.countIn(b) < CATCHES) continue;
      const near = this.threatens(b).length;
      if (near === 0) continue;
      const run = new Set([b]);
      for (const n of run) for (const to of this.threatens(n)) run.add(to);
      const score = run.size * 10 + near;
      if (score <= most) continue;
      most = score;
      best = b;
    }
    return best;
  }

  snapshot(): WorldSnapshot {
    const { uses, rest, towns, list, done, picks, crews, money, feed, month } = this;
    return {
      farmed: [...this.farmed],
      uses: [...uses],
      rest: [...rest],
      towns: [...towns],
      list: [...list],
      done: [...done],
      picks: [...picks],
      crews,
      money,
      feed,
      month,
      blight: [...this.blight],
      burnt: [...this.burnt],
      safe: [...this.safe],
      burning: [...this.burning],
      outbreaks: this.outbreaks,
      raises: this.raises,
    };
  }
  static restore(s: WorldSnapshot): World {
    const world = new World();
    const check = (ok: boolean): void => {
      if (!ok) throw new Error('Bad save');
    };
    const list = (v: unknown, length: number, most: number, whole = true): number[] => {
      check(Array.isArray(v) && (length < 0 || v.length === length));
      for (const n of v as number[])
        check(Number.isFinite(n) && n >= 0 && n <= most && (!whole || Number.isInteger(n)));
      return [...(v as number[])];
    };
    world.farmed = Uint8Array.from(list(s.farmed, SQUARES, 1));
    check(world.farmed[HOME_SQUARE] === 1 && world.farmed.every((on, i) => !on || TERRAIN[i] !== 'sea'));
    world.count = world.farmed.reduce((n, on) => n + on, 0);
    world.uses = list(s.uses, BLOCKS, USES.length - 1);
    world.rest = list(s.rest, BLOCKS, REST);
    world.towns = list(s.towns, BLOCKS, 1);
    world.list = list(s.list, -1, BLOCKS - 1);
    check(new Set(world.list).size === world.list.length);
    world.done = list(s.done, BLOCKS, 100, false);
    world.picks = list(s.picks, -1, 1);
    check(world.picks.length <= CHOICES.length);
    [world.crews] = list([s.crews], 1, CREW_PRICES.length + 2);
    check(world.crews >= 1 && world.bought >= 0);
    [world.money, world.feed] = list([s.money, s.feed], 2, 1e12, false);
    [world.month] = list([s.month], 1, 1e9);
    world.blight = list(s.blight, BLOCKS, DIES);
    world.burnt = list(s.burnt, BLOCKS, BURNS);
    world.safe = list(s.safe, BLOCKS, SAFE);
    world.burning = list(s.burning, -1, BLOCKS - 1);
    check(world.burning.every((b) => world.blight[b] > 0) && new Set(world.burning).size === world.burning.length);
    [world.outbreaks] = list([s.outbreaks], 1, OUTBREAKS.length);
    [world.raises] = list([s.raises], 1, UNION.length);
    return world;
  }
  hash(h: StateHash): void {
    h.words(this.farmed);
    for (const a of [this.uses, this.rest, this.towns, this.list, this.done, this.picks]) h.numbers([a.length, ...a]);
    for (const a of [this.blight, this.burnt, this.safe, this.burning]) h.numbers([a.length, ...a]);
    h.numbers([this.crews, this.money, this.feed, this.month, this.outbreaks, this.raises]);
  }
}
