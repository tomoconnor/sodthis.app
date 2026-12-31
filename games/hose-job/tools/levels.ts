/** Checks every level's saved solution and how forgiving it is: npm run levels. */
import { LEVELS } from '../src/levels';
import { readSolution } from './files';
import { MIN_WINDOW, windows, wins } from './solver';

let bad = 0;
LEVELS.forEach((level, i) => {
  const shots = readSolution(level.id);
  const won = shots !== null && wins(level, shots);
  const around = won ? windows(level, shots) : [];
  const ok = won && Math.min(...around) >= MIN_WINDOW;
  if (!ok) bad++;
  const verdict = !shots ? 'NO SOLUTION SAVED' : !won ? 'SOLUTION FAILS' : ok ? 'ok' : 'TOO FUSSY';
  console.log(
    `${String(i + 1).padStart(2)} ${level.name.padEnd(20)} ${verdict.padEnd(18)} aim ${(shots ?? []).map((s) => s.aim).join(', ')}` +
      `  winning aims in a row: ${around.join(', ')}`,
  );
});
console.log(bad === 0 ? 'Every level is fine.' : `${bad} need attention.`);
if (bad > 0) process.exitCode = 1;
