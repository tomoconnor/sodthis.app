import { levelFiles, loadLevel, loadSolutions, MODES } from './files';
import { replay } from './solver';

/** Loads every shipped level and replays its saved solutions. */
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
    console.log(`${file.padEnd(24)} ${String(total).padStart(5)} grains  ${notes.join('  |  ')}`);
  } catch (error) {
    failed = true;
    console.log(`${file.padEnd(24)} ${(error as Error).message}`);
  }
}
process.exitCode = failed ? 1 : 0;
