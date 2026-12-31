import { type Build, CROP, CROPS, type Command, type Crop, Farm, HOUSES, T, type Upgrade, WIDE } from '../src/sim';

/** Seconds a person is assumed to need. Guesses: these are not playtests. */
export const PACE = { job: 0.4, tool: 1.5, build: 4, menu: 6, day: 3 };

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
}
export const STYLES: readonly Style[] = [
  {
    name: 'cautious',
    wants: ['corn', 'berries', 'hand', 'silos', 'boots', 'hand', 'apples', 'compost', 'silos', 'hand'],
    well: 400,
    hedges: true,
  },
  {
    name: 'automation',
    wants: ['corn', 'hand', 'hand', 'berries', 'silos', 'boots', 'hand', 'silos', 'hand', 'compost', 'boots'],
    well: 600,
  },
  { name: 'wheat only', wants: ['silos', 'hand', 'silos', 'boots', 'hand', 'boots'], well: 300 },
  {
    name: 'wasteful',
    wants: ['almanac', 'corn', 'almanac', 'boots', 'almanac', 'boots', 'boots', 'berries', 'hand', 'silos'],
    wasteful: true,
    well: Number.POSITIVE_INFINITY,
  },
];

export interface Day {
  day: number;
  seconds: number;
  money: number;
  ideas: number;
  jobs: number;
  bought: string[];
}

/** Plays the first phase. Returns what happened each day. */
export function play(farm: Farm, style: Style, limit = 400, log?: Command[]): Day[] {
  const days: Day[] = [];
  const wants = [...style.wants];
  const run = (c: Command): boolean => {
    const ok = farm.run(c);
    if (ok) log?.push(c);
    return ok;
  };
  while (farm.phase === 1 && farm.day < limit) {
    let seconds = PACE.day;
    const bought: string[] = [];
    // Keep a little back for seeds.
    const next = HOUSES[farm.house + 1];
    if (next && farm.money >= next.price + 80 && run({ do: 'house' })) {
      bought.push(next.name);
      seconds += PACE.menu;
      if (farm.phase > 1) {
        days.push({ day: farm.day, seconds, money: farm.money, ideas: farm.ideas, jobs: 0, bought });
        break;
      }
    }
    while (wants.length > 0 && run({ do: 'learn', what: wants[0] })) {
      bought.push(wants.shift()!);
      seconds += PACE.menu;
    }
    const build = (kind: Build, at: number[]): boolean => {
      if (!run({ do: 'build', build: kind, at })) return false;
      bought.push(kind);
      seconds += PACE.build;
      return true;
    };
    const free = (at: number): boolean => farm.canBuildOn(at);
    const cells = (): number[] => Array.from({ length: farm.size }, (_, i) => i);
    const tools = new Set<string>();
    const job = (c: Command): boolean => {
      const jobs = farm.jobs;
      if (!run(c)) return false;
      seconds += PACE.job * (farm.jobs - jobs);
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
      const lee = farm.sheltered();
      const spot = near.find((i) => farm.tile[i] !== T.grass && free(i) && !lee[i]);
      if (spot !== undefined) build('hedge', [spot]);
    }
    if (style.wasteful && farm.money > 60) {
      const spot = near.find(free);
      if (spot !== undefined) build('road', [spot]);
    }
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
        farm.cell(12 - d, y),
      ]).flat();
      const at = road.filter(free);
      if (at.length > 0) build('road', at);
    }
    seconds += tools.size * PACE.tool;
    days.push({ day: farm.day, seconds, money: farm.money, ideas: farm.ideas, jobs: farm.jobs, bought });
    run({ do: 'day' });
  }
  return days;
}

export const fresh = (seed: number): Farm => new Farm(seed);
