import { FARM, HOME_STAR, LINK, apart, type Space, type SpaceAct, STARS, STRAY, WILD } from '../src/sim';

/** How a bot plays the sixth phase. */
export interface SpaceStyle {
  readonly name: string;
  readonly picks: readonly (0 | 1)[];
  /** Keeps farms in touch: gates and checks where they do most good, and strays first. */
  readonly careful: boolean;
  /** Leaves probes to go by themselves as soon as they can. */
  readonly alone: boolean;
}
export const SPACE_STYLES: readonly SpaceStyle[] = [
  { name: 'careful', picks: [1, 1, 1], careful: true, alone: false },
  { name: 'fast', picks: [0, 0, 0], careful: true, alone: false },
  { name: 'lazy', picks: [0, 1, 0], careful: true, alone: true },
  { name: 'wasteful', picks: [0, 0, 0], careful: false, alone: true },
];

/** Plays until every star is farmed. Returns the years at which something was decided. */
export function playSpace(space: Space, style: SpaceStyle, most = 3000, until = STARS.length): number[] {
  const decided: number[] = [];
  const run = (a: SpaceAct): boolean => {
    const ok = space.run(a);
    if (ok && a.act !== 'year') decided.push(space.year);
    return ok;
  };
  const farms = (): number[] => STARS.map((_, i) => i).filter((i) => space.state[i] === FARM);
  const inTouch = (t: boolean[]): number => t.filter(Boolean).length;
  while (!space.whole && space.year < most && space.count < until) {
    if (space.choice) run({ act: 'choose', option: style.picks[space.picks.length] });
    if (style.alone && !space.alone) run({ act: 'alone' });
    const touch = space.touch();
    const out = farms().filter((i) => !touch[i]);
    if (space.spare > 0 && out.length > 0) {
      let best: [number, number] | null = null;
      let good = inTouch(touch);
      if (style.careful) {
        for (const a of farms().filter((i) => touch[i]))
          for (const b of out) {
            if (space.refusal({ act: 'gate', from: a, to: b })) continue;
            const n = inTouch(space.touch(-1, [a, b]));
            if (n > good) [best, good] = [[a, b], n];
          }
      } else if (space.year % 15 === 0) best = [farms().find((i) => space.gateOf(i) === null) ?? HOME_STAR, out[0]];
      if (best) run({ act: 'gate', from: best[0], to: best[1] });
    }
    if (style.careful && out.length > 0 && space.year % 3 === 0) {
      // Whichever farm would bring most of them back, if it did the checking.
      let best = -1;
      let good = inTouch(touch);
      for (const i of farms()) {
        if (!touch[i] || space.checks[i] || i === HOME_STAR) continue;
        const was = space.age[i];
        space.checks[i] = 1;
        space.age[i] = 4;
        const n = inTouch(space.touch());
        space.checks[i] = 0;
        space.age[i] = was;
        if (n > good) [best, good] = [i, n];
      }
      if (best >= 0) run({ act: 'check', star: best });
    }
    const near = (i: number): number => {
      const from = space.from(i);
      return from === null ? 99 : apart(from, i);
    };
    const want = STARS.map((_, i) => i)
      .filter((i) => space.state[i] !== FARM && !space.going(i) && space.from(i) !== null)
      .map((i) => {
        const score = style.careful
          ? space.cost(i) / [1, 0.6, 1.6][STARS[i].kind] -
            (space.state[i] === STRAY ? 40 : 0) +
            (near(i) > LINK && space.spare < 1 ? 80 : 0) +
            (space.touch(i)[i] || near(i) > LINK ? 0 : 25)
          : i;
        return { i, score };
      })
      .sort((a, b) => a.score - b.score);
    // It saves for the one it wants, rather than settle for another.
    if (want.length > 0 && (style.careful || space.year % 3 === 0)) run({ act: 'send', star: want[0].i });
    run({ act: 'year' });
  }
  return decided;
}
export { WILD };
