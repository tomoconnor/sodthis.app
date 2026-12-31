import {
  ANIMAL,
  ANIMALS,
  BUILD,
  type Build,
  CROP,
  CROPS,
  type Command,
  type Crop,
  edgesRound,
  Farm,
  GOOD,
  type Good,
  HOUSES,
  RECIPES,
  T,
  type Upgrade,
  WIDE,
  DRONE_SEEDS,
  DUTIES,
  LIE,
  NATURE,
  PLANS,
} from '../src/sim';

/** Seconds a person is assumed to need. Guesses: these are not playtests. */
/** `tap` is a job done one tile at a time, before dragging is learned. */
export const PACE = { job: 0.4, tap: 0.7, tool: 1.5, build: 4, menu: 6, day: 3, run: 2.5 };

export interface Style {
  readonly name: string;
  /** Upgrades in the order wanted. */
  readonly wants: readonly Upgrade[];
  /** Throws money at pointless things. */
  readonly wasteful?: boolean;
  /** Builds a well once it has this much. Infinity never does. */
  readonly well: number;
  /** Plants a few hedges. */
  readonly hedges?: boolean;
  /** What it does with the yard: paddocks it wants, and most factories. */
  readonly paddocks: number;
  readonly factories: number;
  /** Ideas wanted in the third phase, in order. */
  readonly thirds: readonly Upgrade[];
  /** The share of its drones it puts on ideas. */
  readonly study: number;
}
export const STYLES: readonly Style[] = [
  {
    name: 'cautious',
    wants: [
      'corn',
      'dragTill',
      'berries',
      'hand',
      'silos',
      'boots',
      'hand',
      'apples',
      'compost',
      'silos',
      'hand',
      'sheep',
      'baking',
      'hand',
      'cows',
      'machines',
      'tractor',
      'knitting',
      'hand',
      'pigs',
      'pizza',
      'machines',
      'hand',
      'hand',
    ],
    paddocks: 4,
    study: 0.2,
    thirds: [
      'rotors',
      'export',
      'spray',
      'soil',
      'rotors',
      'export',
      'agent',
      'soil',
      'rotors',
      'export',
      'broker',
      'spray',
    ],
    factories: 6,
    well: 400,
    hedges: true,
  },
  {
    name: 'automation',
    wants: [
      'corn',
      'dragTill',
      'hand',
      'hand',
      'berries',
      'silos',
      'boots',
      'hand',
      'silos',
      'hand',
      'compost',
      'boots',
      'tractor',
      'foreman',
      'sheep',
      'hand',
      'machines',
      'hand',
      'cows',
      'knitting',
      'machines',
      'hand',
      'pigs',
      'pizza',
      'machines',
      'hand',
    ],
    paddocks: 3,
    study: 0.35,
    thirds: ['rotors', 'rotors', 'agent', 'broker', 'export', 'soil', 'rotors', 'export', 'soil', 'export'],
    factories: 5,
    well: 600,
  },
  {
    name: 'wheat only',
    wants: [
      'dragTill',
      'silos',
      'hand',
      'silos',
      'boots',
      'hand',
      'boots',
      'machines',
      'hand',
      'machines',
      'tractor',
      'hand',
    ],
    paddocks: 0,
    study: 0.1,
    thirds: ['rotors', 'export', 'export', 'rotors', 'export', 'soil', 'rotors', 'soil'],
    factories: 3,
    well: 300,
  },
  {
    name: 'wasteful',
    wants: [
      'almanac',
      'corn',
      'dragTill',
      'dragWater',
      'almanac',
      'boots',
      'almanac',
      'boots',
      'boots',
      'berries',
      'hand',
      'silos',
      'cows',
      'machines',
      'machines',
      'foreman',
      'pigs',
      'sheep',
      'hand',
      'pizza',
    ],
    paddocks: 5,
    study: 0.5,
    thirds: ['spray', 'spray', 'agent', 'broker', 'spray', 'soil', 'rotors', 'export', 'rotors'],
    factories: 8,
    wasteful: true,
    well: Number.POSITIVE_INFINITY,
  },
];

/** One day of the third phase, left to run on Play, with a look at the numbers and one or two changes. */
function valley(farm: Farm, style: Style, thirds: Upgrade[], run: (c: Command) => boolean): Day {
  let seconds = PACE.run;
  const bought: string[] = [];
  const did = (c: Command, what: string, cost = PACE.menu): boolean => {
    if (!run(c)) return false;
    bought.push(what);
    seconds += cost;
    return true;
  };
  const seen = farm.yesterday;
  did({ do: 'house' }, 'Tower');
  while (thirds.length > 0 && farm.priceNext(thirds[0]) === null) thirds.shift();
  while (thirds.length > 0 && did({ do: 'learn', what: thirds[0] }, thirds[0])) thirds.shift();
  const full = (seen?.full ?? 0) > 10 || farm.stored > farm.room * 0.8;
  if (full && farm.money > BUILD.depot.price) {
    const spot = [...farm.tile.keys()].find((i) => {
      const tiles = farm.covers('depot', [i]);
      const free = tiles.length > 0 && tiles.every((t) => [T.grass, T.soil, T.crop].some((k) => k === farm.tile[t]));
      return free && tiles.some((t) => farm.byRoad(t));
    });
    if (spot !== undefined) {
      for (const t of farm.covers('depot', [spot])) run({ do: 'clear', at: t });
      did({ do: 'build', build: 'depot', at: [spot] }, 'depot', PACE.build);
    }
  }
  // Behind with the work means more drones; otherwise more land.
  const left = seen?.left ?? 0;
  const behind = farm.droneCount < 2 || left > farm.droneJobs / 4;
  if (behind || style.wasteful)
    while (farm.droneCount < 60 && did({ do: 'drone' }, 'drone', 1.5))
      if (!style.wasteful && farm.money < 2 * farm.dronePrice) break;
  if (!behind) {
    const taste = { river: 3, rich: 2, calm: 1, plain: 0 };
    const [plot] = LIE.map((_, i) => i)
      .filter((i) => farm.refusal({ do: 'land', plot: i }) === null)
      .sort((a, b) => taste[LIE[b]] - taste[LIE[a]]);
    if (plot !== undefined) did({ do: 'land', plot }, NATURE[LIE[plot]].name);
  }
  const crops = CROPS.filter((c) => farm.knows(c));
  farm.plans.forEach((plan, plot) => {
    if (plan > 0 || !farm.owned[plot]) return;
    const uses = (c: Crop): number => farm.plans.filter((p) => PLANS[p] === c).length;
    const fits = crops.filter((c) => !CROP[c].thirsty || LIE[plot] === 'river');
    const crop =
      LIE[plot] === 'river' && farm.knows('apples') ? 'apples' : fits.reduce((a, b) => (uses(b) <= uses(a) ? b : a));
    did({ do: 'plan', plot, plan: crop }, `${crop} on ${plot}`);
  });
  // Share them out: enough seeds not to buy any, a fifth or so on ideas while there is anything to learn, the rest in the fields.
  const count = farm.droneCount;
  const { bought: spent = 0, seed: sown = 0 } = seen ?? {};
  const seeds =
    spent > DRONE_SEEDS / 2 || farm.drones[1] > 0 ? Math.min(Math.round(sown / DRONE_SEEDS), Math.floor(count / 3)) : 0;
  const ideas = thirds.length > 0 ? Math.round(count * style.study) : 0;
  const idle = seen && left === 0 && seen.did < farm.droneJobs * 0.85 ? 1 : 0;
  const want = [count - seeds - ideas, seeds, ideas];
  const most = (sign: number): number =>
    want.map((w, i) => sign * (farm.drones[i] - w)).reduce((m, v, i, all) => (v > all[m] ? i : m), 0);
  const [from, to] = [most(1), most(-1)];
  if (count > 2 && farm.drones[from] - want[from] >= 1 && want[to] - farm.drones[to] >= 1 && !(idle && to === 0))
    did({ do: 'duty', from: DUTIES[from], to: DUTIES[to] }, `${DUTIES[from]} to ${DUTIES[to]}`, 3);
  return { day: farm.day, seconds, money: farm.money, ideas: farm.ideas, jobs: seen?.did ?? 0, bought };
}

export interface Day {
  day: number;
  seconds: number;
  money: number;
  ideas: number;
  jobs: number;
  bought: string[];
}

/** The farm as it starts. */
const home = new Farm(0).bounds;

/** Plays until it reaches phase `until`. Returns what happened each day. */
export function play(farm: Farm, style: Style, limit = 400, log?: Command[], until = 2): Day[] {
  const days: Day[] = [];
  const wants = [...style.wants];
  const run = (c: Command): boolean => {
    const ok = farm.run(c);
    if (ok) log?.push(c);
    return ok;
  };
  const thirds = [...style.thirds];
  while (farm.phase < until && farm.day < limit) {
    if (farm.phase >= 3) {
      const day = valley(farm, style, thirds, run);
      days.push(day);
      if (farm.phase < until) run({ do: 'day' });
      continue;
    }
    let seconds = PACE.day;
    const bought: string[] = [];
    // Keep a little back for seeds.
    const next = HOUSES[farm.house + 1];
    if (next && farm.money >= next.price + 80 && run({ do: 'house' })) {
      bought.push(next.name);
      seconds += PACE.menu;
      if (farm.phase >= until) {
        days.push({ day: farm.day, seconds, money: farm.money, ideas: farm.ideas, jobs: 0, bought });
        break;
      }
    }
    // Take whatever can be paid for and slept in, in order, but wait for the yard's own.
    for (;;) {
      const at = wants.findIndex((w) => !farm.refusal({ do: 'learn', what: w }));
      const first = wants.findIndex((w) => farm.priceNext(w) !== null);
      if (at < 0 || (at > first && farm.phase < 2 && wants[first] !== 'hand')) break;
      const [what] = wants.splice(at, 1);
      run({ do: 'learn', what });
      bought.push(what);
      seconds += PACE.menu;
    }
    const build = (kind: Build, at: number[]): boolean => {
      if (!run({ do: 'build', build: kind, at })) return false;
      bought.push(kind);
      seconds += PACE.build;
      return true;
    };
    const free = (at: number): boolean => farm.canBuildOn(at);
    const keep = 250;
    /** Land set aside below a second road for factories, and above it for animals. */
    const yard = (): void => {
      const { x0, y1 } = home;
      const y = y1 - 5;
      const road = Array.from({ length: 24 }, (_, i) => farm.cell(x0 + 3 + i, y));
      if (farm.tile[road[0]] !== T.road) {
        if (farm.money < 240 + keep) return;
        for (const at of road) run({ do: 'clear', at });
        if (!build('road', road)) return;
      }
      const spot = (kind: 'factory' | 'paddock'): number | null => {
        const n = kind === 'factory' ? 2 : 3;
        const top = kind === 'factory' ? y + 1 : y - 3;
        for (let x = x0 + 3; x + n <= x0 + 27; x += n) {
          const at = farm.cell(x, top);
          if (!farm.placeAt(at)) return at;
        }
        return null;
      };
      const put = (kind: 'factory' | 'paddock'): number | null => {
        const at = spot(kind);
        if (at === null || farm.money < BUILD[kind].price + keep) return null;
        for (const t of farm.covers(kind, [at])) run({ do: 'clear', at: t });
        return build(kind, [at]) ? at : null;
      };
      // Orders worth more than they would fetch are always taken.
      farm.orders.forEach((o, order) => {
        if (!o.taken && run({ do: 'take', order })) {
          bought.push('order');
          seconds += PACE.menu;
        }
      });
      const made = (g: Good): number => farm.places.filter((p) => p.makes >= 0 && RECIPES[p.makes].makes === g).length;
      const supply = (g: Good): number => {
        const crop = CROPS.find((c) => c === g);
        if (crop) return (planted(crop) * CROP[crop].gives) / farm.daysFor(crop);
        const herd = farm.places.filter((p) => p.count > 0 && ANIMAL[ANIMALS[p.animal]].gives[0] === g);
        return herd.reduce((n, p) => n + p.count * ANIMAL[ANIMALS[p.animal]].gives[1], 0) + made(g) * farm.batches;
      };
      const used = (g: Good): number =>
        farm.places.reduce((n, p) => {
          const need = p.makes >= 0 ? (RECIPES[p.makes].needs.find(([k]) => k === g)?.[1] ?? 0) : 0;
          return n + need * farm.batches;
        }, 0);
      const bestRecipe = (): number => {
        let best = -1;
        let most = 0;
        RECIPES.forEach((recipe, i) => {
          if (!farm.knowsRecipe(i)) return;
          const share = Math.min(1, ...recipe.needs.map(([g, n]) => (supply(g) - used(g)) / (n * farm.batches)));
          const adds = GOOD[recipe.makes].price - recipe.needs.reduce((n, [g, k]) => n + GOOD[g].price * k * 0.7, 0);
          const gain = (share * adds) / (1 + made(recipe.makes));
          if (gain > most && share > 0.3) {
            most = gain;
            best = i;
          }
        });
        return best;
      };
      const herds = farm.places.filter((p) => p.kind === 'paddock');
      if (herds.length < style.paddocks && herds.every((p) => p.count > 0)) put('paddock');
      for (const p of farm.places) {
        if (p.kind !== 'paddock') continue;
        // The dearest kind known that there is not already a paddock of.
        const kinds = ANIMALS.filter((a) => farm.knowsAnimal(a));
        const fresh = kinds.filter((a) => !herds.some((h) => h.animal === ANIMALS.indexOf(a)));
        const animal = p.animal >= 0 ? ANIMALS[p.animal] : (fresh.at(-1) ?? kinds.at(-1)!);
        const count = Math.min(ANIMAL[animal].fits - p.count, Math.floor((farm.money - keep) / ANIMAL[animal].price));
        if (count > 0 && run({ do: 'buy', at: p.at, animal, count })) {
          bought.push(animal);
          seconds += PACE.menu;
        }
      }
      const works = farm.places.filter((p) => p.kind === 'factory');
      for (const p of works)
        if (p.makes < 0 && !p.auto) {
          const recipe = bestRecipe();
          if (recipe >= 0 && run({ do: 'make', at: p.at, recipe })) {
            bought.push(`make ${RECIPES[recipe].makes}`);
            seconds += PACE.menu;
          }
        }
      if (works.length < style.factories && works.every((p) => p.makes >= 0)) {
        const recipe = bestRecipe();
        if (recipe >= 0) {
          const at = put('factory');
          if (at !== null) run({ do: 'make', at, recipe });
        }
      }
    };
    const cells = (): number[] => Array.from({ length: farm.size }, (_, i) => i);
    const tools = new Set<string>();
    const job = (c: Command): boolean => {
      const jobs = farm.jobs;
      if (!run(c)) return false;
      const slow = (c.do === 'till' && !farm.has('dragTill')) || (c.do === 'water' && !farm.has('dragWater'));
      seconds += (slow ? PACE.tap : PACE.job) * (farm.jobs - jobs);
      tools.add(c.do === 'plant' ? c.crop : c.do);
      return true;
    };

    for (const at of cells()) if (farm.ripe(at)) job({ do: 'harvest', at });
    if (farm.stored > farm.room * 0.6 && farm.money > 90) {
      const spot = cells().find((i) => free(i) && farm.byRoad(i));
      if (spot !== undefined) build('silo', [spot]);
    }
    const crops = CROPS.filter((c) => farm.knows(c));
    const planted = (c: Crop): number => cells().filter((i) => farm.cropAt(i) === c).length;
    const best = (at: number): Crop => {
      const value = (c: Crop): number => {
        const s = CROP[c];
        if (s.thirsty && !farm.piped()[at]) return -1;
        const count = farm.piped()[at] ? s.wetGives : s.gives;
        const glut = 1 / (1 + (planted(c) * s.gives) / (s.days * 80));
        return (count * s.price * glut - s.seed) / Math.sqrt(s.days);
      };
      return crops.reduce((a, b) => (value(b) > value(a) ? b : a));
    };
    const reach = farm.reach();
    const mid = farm.cell(WIDE >> 1, farm.tall >> 1);
    const far = (i: number): number =>
      Math.abs((i % WIDE) - (mid % WIDE)) + Math.abs(Math.floor(i / WIDE) - Math.floor(mid / WIDE));
    const near = cells()
      .filter((i) => reach[i] && !farm.byRoad(i))
      .sort((a, b) => far(a) - far(b));
    if (farm.money > style.well && !cells().some((i) => farm.tile[i] === T.well)) {
      const y = (farm.tall >> 1) + 3;
      if (build('well', [farm.cell(WIDE >> 1, y)]))
        build('pipe', [1, 2, 3, 4, 5, 6].map((d) => farm.cell((WIDE >> 1) + d, y)).filter(free));
    }
    if (style.hedges && farm.day >= 8 && farm.money > 300) {
      // Six by six fields, the one with most crops at risk first.
      const lee = farm.sheltered();
      const open = (x: number, y: number): number =>
        cells().filter((i) => {
          const [dx, dy] = [(i % WIDE) - x, Math.floor(i / WIDE) - y];
          return dx >= 0 && dy >= 0 && dx < 6 && dy < 6 && farm.tile[i] === T.crop && !lee[i];
        }).length;
      let most = 8;
      let field: [number, number] | null = null;
      for (let y = home.y0; y < home.y1; y += 6)
        for (let x = home.x0; x < home.x1; x += 6)
          if (open(x, y) > most) {
            most = open(x, y);
            field = [x, y];
          }
      if (field) {
        const [x, y] = field;
        const at = edgesRound(farm.cell(x, y), farm.cell(x + 5, y + 5)).filter((id) => farm.canHedge(id));
        if (at.length > 0) build('hedge', at);
      }
    }
    if (style.wasteful && farm.money > 60) {
      const spot = near.find(free);
      if (spot !== undefined) build('road', [spot]);
    }
    if (farm.phase === 2) yard();
    for (const at of near) if (farm.tile[at] === T.soil && farm.jobsLeft > 0) job({ do: 'plant', at, crop: best(at) });
    for (const at of near) {
      if (farm.jobsLeft < 2 || farm.money < 20) break;
      if (farm.tile[at] === T.grass && job({ do: 'till', at })) job({ do: 'plant', at, crop: best(at) });
    }
    // Run out of land near a road: make the road longer.
    if (farm.jobsLeft > 10 && farm.money > 120) {
      const y = farm.tall >> 1;
      const road = Array.from({ length: 5 }, (_, d) => [
        farm.cell((WIDE >> 1) + 3 + d, y),
        farm.cell((WIDE >> 1) - 3 - d, y),
      ]).flat();
      const at = road.filter(free);
      if (at.length > 0) build('road', at);
    }
    const { lessonNow } = farm;
    if (lessonNow && 'done' in lessonNow.count && lessonNow.count.done === 'water')
      for (const at of near) if (farm.lessonNow === lessonNow) job({ do: 'water', at });
    seconds += tools.size * PACE.tool;
    days.push({ day: farm.day, seconds, money: farm.money, ideas: farm.ideas, jobs: farm.jobs, bought });
    run({ do: 'day' });
  }
  return days;
}

export const fresh = (seed: number): Farm => new Farm(seed);
