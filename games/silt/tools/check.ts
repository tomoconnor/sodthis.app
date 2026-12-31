import { levelFiles, loadLevel, loadSolutions, MODES } from './files';
import { rate } from './difficulty';
import { replay } from './solver';

/** Loads every shipped level, replays its saved solutions and rates its difficulty. */
let failed = false;
for (const file of levelFiles()) {
  try {
    const level = loadLevel(file);
    const solutions = loadSolutions(level.id);
    const total = level.blocks.reduce((n, b) => n + b.capacity, 0);
    const notes = MODES.map((mode) => {
      const moves = solutions[mode];
      if (!moves) {
        failed = true;
        return `${mode}: NO SAVED SOLUTION`;
      }
      const { won, left } = replay(level, moves, mode === 'sweep');
      if (!won) {
        failed = true;
        return `${mode}: SAVED SOLUTION DOES NOT WIN`;
      }
      const tail = left.filter((n) => n < total * 0.04).length - 1;
      return `${mode}: ${moves.length} moves, ${tail} on the last 4%`;
    });
    const d = solutions.exact && rate(level, solutions.exact);
    const rating = d ? `  |  plans ${d.quiet} ahead, casual wins ${Math.round(d.casual * 100)}%` : '';
    console.log(`${level.tier.padEnd(6)} ${file.padEnd(24)} ${notes.join('  |  ')}${rating}`);
  } catch (error) {
    failed = true;
    console.log(`${file.padEnd(24)} ${(error as Error).message}`);
  }
}
process.exitCode = failed ? 1 : 0;
