import {
  besideBlock,
  BLOCK_SQUARES,
  BLOCKS,
  CREW_PRICES,
  HUNGER,
  LANDFORM,
  TERRAIN,
  TOWNS,
  type Use,
  USES,
  type World,
  type WorldAct,
} from '../src/sim';

/** How a bot plays the fourth phase. */
export interface WorldStyle {
  readonly name: string;
  /** Which of each pair it takes. */
  readonly picks: readonly (0 | 1)[];
  /** Share of blocks it gives to machines. */
  readonly machines: number;
  /** Buys towns out, rather than going round them. */
  readonly buys: boolean;
  /** Burns blight, and keeps neighbours different. */
  readonly careful: boolean;
  /** Never changes what land is for unless stuck, and goes anywhere. */
  readonly careless?: boolean;
}
export const WORLD_STYLES: readonly WorldStyle[] = [
  { name: 'cautious', picks: [1, 1, 1, 0, 0], machines: 0.25, buys: false, careful: true },
  { name: 'machines', picks: [0, 0, 0, 1, 0], machines: 0.4, buys: true, careful: true },
  { name: 'food', picks: [1, 0, 1, 0, 1], machines: 0, buys: true, careful: false },
  { name: 'wasteful', picks: [1, 1, 1, 1, 1], machines: 0.05, buys: false, careful: false, careless: true },
];

/** Plays until the world is farmed. Returns the months at which something was decided. */
export function playWorld(world: World, style: WorldStyle, most = 3000, until = 2): number[] {
  const decided: number[] = [];
  const run = (a: WorldAct): boolean => {
    const ok = world.run(a);
    if (ok && a.act !== 'month') decided.push(world.month);
    return ok;
  };
  while (!world.whole && world.month < most && world.count < until * 1000) {
    if (world.choice) run({ act: 'choose', option: style.picks[world.picks.length] });
    const { bought } = world;
    if (world.money > (CREW_PRICES[bought] ?? Number.POSITIVE_INFINITY) * (style.careless ? 3 : 1.25))
      run({ act: 'crew' });
    for (const [b] of TOWNS)
      if (
        style.buys &&
        world.towns[b] &&
        world.money > world.townPrice(b) * 1.5 &&
        besideBlock(b).some((n) => world.finished(n))
      )
        run({ act: 'town', block: b });
    if (world.spare > 0) {
      const cost = (b: number): number =>
        BLOCK_SQUARES[b].reduce((n, i) => n + LANDFORM[TERRAIN[i]].work + 5 * LANDFORM[TERRAIN[i]].feed, 0) /
        BLOCK_SQUARES[b].length;
      const open = Array.from({ length: BLOCKS }, (_, b) => b)
        .filter((b) => !world.list.includes(b) && world.next(b) !== null && !world.refusal({ act: 'send', block: b }))
        .sort((a, b) => (style.careless ? a - b : cost(a) - cost(b)));
      if (open.length > 0) {
        const [block] = open;
        run({ act: 'send', block });
        const has = (u: Use): number => world.uses.filter((v, b) => USES[v] === u && world.countIn(b) > 5).length;
        const all = Math.max(1, world.uses.filter((_, b) => world.countIn(b) > 5).length);
        const thirsty = BLOCK_SQUARES.flat().some((i) => TERRAIN[i] === 'desert' && !world.farmed[i]);
        const use: Use =
          thirsty && has('feed') < all * 0.18 && all > 2
            ? 'feed'
            : has('machines') < all * style.machines || (world.yieldOf('food') > HUNGER && !style.careless)
              ? 'machines'
              : 'food';
        const alike = (u: Use): number =>
          besideBlock(block).filter((n) => world.countIn(n) > 0 && USES[world.uses[n]] === u).length;
        // Of the uses it can do with, the one fewest neighbours share.
        const open_ = thirsty ? USES : USES.filter((u) => u !== 'feed');
        run({
          act: 'use',
          block,
          use: style.careful && alike(use) > 1 ? open_.reduce((a, u) => (alike(u) < alike(a) ? u : a), use) : use,
        });
      }
    }
    // Stuck for fertiliser: turn over a finished block.
    if (world.month % 10 === 0 && world.feed < 4 && world.working.some((b) => world.short(b) === 'feed')) {
      const block = world.uses.findIndex((v, b) => USES[v] !== 'feed' && world.finished(b));
      if (block >= 0) run({ act: 'use', block, use: 'feed' });
    }
    if (style.careful)
      for (let b = 0; b < BLOCKS; b++)
        if (
          world.blight[b] > 0 &&
          !world.burning.includes(b) &&
          world.burning.length < world.crews &&
          world.threatens(b).length > 0
        )
          run({ act: 'burn', block: b });
    // Towns that hold out together have to be bought in the end.
    if (world.working.length === 0 && world.list.length === 0)
      for (const [b] of TOWNS) if (world.towns[b] && run({ act: 'town', block: b })) break;
    run({ act: 'month' });
  }
  return decided;
}
