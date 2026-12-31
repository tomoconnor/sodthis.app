/**
 * Plays the game with each bot and reports the pace. Run with `npm run balance`, or `npm run balance gates` for one.
 * Bot times are not human times: people hesitate, look around and take worse routes.
 */
import { LEVEL } from '../src/content';
import { inRect } from '../src/sim';
import { play, POLICIES, type Policy } from './bots';

const only = process.argv[2] as Policy | undefined;
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const areaOf = (id: string): string => {
  const p = LEVEL.pads.find((q) => q.id === id);
  return LEVEL.areas.find((a) => p && inRect(a, p.x, p.z))?.name ?? '?';
};

for (const policy of only ? [only] : POLICIES) {
  const run = play(LEVEL, policy);
  console.log(
    `\n${policy}: ${run.finished ? 'finished' : 'DID NOT FINISH'} in ${clock(run.seconds)}, ` +
      `longest gap ${clock(run.longestGap)}, ${run.trips} trips, stuck ${run.stuck} times`,
  );
  let last = 0;
  for (const p of run.purchases) {
    console.log(`  ${clock(p.at).padStart(6)}  +${clock(p.at - last).padStart(5)}  ${p.id.padEnd(14)} ${areaOf(p.id)}`);
    last = p.at;
  }
}
console.log('\nBot times are not human times.');
