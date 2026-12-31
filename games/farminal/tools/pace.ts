import { fresh, play, STYLES } from './bot';

const UNTIL = 4;
console.log('By bots, phase by phase. The minutes assume how fast a person is: these are not playtests.\n');
for (const style of STYLES) {
  const runs = [1, 2, 3, 4, 5, 6].map((seed) => {
    const farm = fresh(seed);
    const days = play(farm, style, 700, undefined, UNTIL);
    const minutes = days.reduce((a, d) => a + d.seconds, 0) / 60;
    // A useful decision is anything bought or built.
    let gap = 0;
    let longest = 0;
    for (const d of days) {
      gap += d.seconds;
      if (d.bought.length > 0) gap = 0;
      longest = Math.max(longest, gap);
    }
    const first = days.findIndex((d) => d.bought.includes('Works'));
    const early = days.slice(0, first + 1).reduce((a, d) => a + d.seconds, 0) / 60;
    const second = days.findIndex((d) => d.bought.includes('Headquarters'));
    const middle = days.slice(first + 1, second + 1).reduce((a, d) => a + d.seconds, 0) / 60;
    let quiet = 0;
    gap = 0;
    for (const d of days.slice(second + 1)) {
      gap = d.bought.length > 0 ? 0 : gap + d.seconds;
      quiet = Math.max(quiet, gap);
    }
    return { farm, days, minutes, longest, early, middle, late: minutes - early - middle, quiet };
  });
  const show = (f: (r: (typeof runs)[number]) => number): string =>
    runs.map((r) => f(r).toFixed(0).padStart(4)).join('');
  console.log(
    style.name.padEnd(12),
    'days',
    show((r) => r.farm.day),
    '  minutes: phase 1',
    show((r) => r.early),
    '  phase 2',
    show((r) => r.middle),
    '  phase 3',
    show((r) => r.late),
  );
  console.log(
    ' '.repeat(12),
    'gap ',
    show((r) => r.longest),
    '  in phase 3',
    show((r) => r.quiet),
    '  rescued',
    show((r) => r.farm.rescued),
    '  orders',
    show((r) => r.farm.filled),
    '  phase reached',
    show((r) => r.farm.phase),
  );
  const { days } = runs[0];
  if (process.argv.includes('--days'))
    for (const d of days)
      console.log(
        `  ${d.day}  $${d.money}  ${d.ideas} ideas  ${d.jobs} jobs  ${d.seconds.toFixed(0)}s  ${d.bought.join(' ')}`,
      );
}
