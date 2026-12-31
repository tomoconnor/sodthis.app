import { fresh, play, STYLES } from './bot';

console.log('Phase 1, by bots. The minutes assume how fast a person is: these are not playtests.\n');
for (const style of STYLES) {
  const runs = [1, 2, 3, 4, 5, 6].map((seed) => {
    const farm = fresh(seed);
    const days = play(farm, style);
    const minutes = days.reduce((a, d) => a + d.seconds, 0) / 60;
    // A useful decision is anything bought or built.
    let gap = 0;
    let longest = 0;
    for (const d of days) {
      gap += d.seconds;
      if (d.bought.length > 0) gap = 0;
      longest = Math.max(longest, gap);
    }
    return { farm, days, minutes, longest };
  });
  const show = (f: (r: (typeof runs)[number]) => number): string =>
    runs.map((r) => f(r).toFixed(0).padStart(4)).join('');
  console.log(
    style.name.padEnd(12),
    'days',
    show((r) => r.farm.day),
    '  minutes',
    show((r) => r.minutes),
  );
  console.log(
    ' '.repeat(12),
    'gap ',
    show((r) => r.longest),
    '  rescued',
    show((r) => r.farm.rescued),
  );
  const { days } = runs[0];
  if (process.argv.includes('--days'))
    for (const d of days)
      console.log(
        `  ${d.day}  $${d.money}  ${d.ideas} ideas  ${d.jobs} jobs  ${d.seconds.toFixed(0)}s  ${d.bought.join(' ')}`,
      );
}
