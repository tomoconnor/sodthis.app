/** Searches for a solution: npm run solve -- <level id or JSON file> [options]. See the README. */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { LEVELS } from '../src/levels';
import { loadLevel } from '../src/levels/loader';
import { writeSolution } from './files';
import { solve } from './solver';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    step: { type: 'string', default: '4' },
    beam: { type: 'string', default: '12' },
    'max-runs': { type: 'string', default: '20000' },
    'min-window': { type: 'string', default: '11' },
    save: { type: 'boolean', default: false },
  },
});
const whole = (name: 'step' | 'beam' | 'max-runs' | 'min-window'): number => {
  const n = Number(values[name]);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} must be a whole number above 0`);
  return n;
};
const target = positionals[0];
if (!target) throw new Error('Which level? Give an id, such as "toaster", or a JSON file.');
const level = target.endsWith('.json')
  ? loadLevel(JSON.parse(readFileSync(target, 'utf8')))
  : LEVELS.find((l) => l.id === target);
if (!level) throw new Error(`No level "${target}". There are: ${LEVELS.map((l) => l.id).join(', ')}`);

const started = performance.now();
const result = solve(level, {
  step: whole('step'),
  beam: whole('beam'),
  maxRuns: whole('max-runs'),
  minWindow: whole('min-window'),
});
console.log(
  `${level.name}: ${result.runs} volleys simulated in ${((performance.now() - started) / 1000).toFixed(1)} s`,
);
if (result.status === 'solved') {
  console.log(`SOLVED in ${result.shots.length}: aim ${result.shots.map((s) => s.aim).join(', then ')}`);
  console.log(`Winning aims in a row around each shot: ${result.windows.join(', ')}`);
  if (Math.min(...result.windows) < whole('min-window')) console.log('TOO FUSSY: nothing more forgiving was found.');
  else if (values.save) writeSolution(level.id, result.shots);
} else if (result.status === 'exhausted') {
  console.log('EXHAUSTED: every aim of every volley was tried, and none wins (without recalling balls early).');
} else {
  console.log('LIMIT REACHED: nothing found, but not everything was tried. This does not mean it cannot be solved.');
}
if (result.status !== 'solved') process.exitCode = 1;
