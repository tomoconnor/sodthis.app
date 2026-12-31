import { parseArgs } from 'node:util';
import { levelFiles, loadLevel, loadSolutions, MODES, saveSolutions, type Mode } from './files';
import { replay, shorten, solve } from './solver';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    ms: { type: 'string', default: '30000' },
    nodes: { type: 'string', default: '400000' },
    'move-cost': { type: 'string', default: '2' },
    mode: { type: 'string' },
    save: { type: 'boolean', default: false },
  },
});
const modes: readonly Mode[] = MODES.filter((m) => !values.mode || m === values.mode);
if (positionals.length === 0 || modes.length === 0) {
  console.error(
    'Usage: npm run solve -- <level.json> [--mode exact|sweep] [--ms N] [--nodes N] [--move-cost N] [--save]',
  );
  console.error(`Shipped levels: ${levelFiles().join(', ')}`);
  process.exit(2);
}

for (const file of positionals) {
  const level = loadLevel(file);
  for (const mode of modes) {
    const sweep = mode === 'sweep';
    const result = solve(level, {
      sweep,
      maxMs: Number(values.ms),
      maxNodes: Number(values.nodes),
      moveCost: Number(values['move-cost']),
    });
    const effort = `${result.nodes} nodes, ${(result.ms / 1000).toFixed(1)} s`;
    if (result.status === 'exhausted') {
      console.log(`${level.id} [${mode}]: exhausted, every settled position tried and none wins (${effort})`);
    } else if (result.status === 'limit') {
      console.log(
        `${level.id} [${mode}]: ${result.reason} limit reached, so it is not known if this can be won (${effort})`,
      );
    } else {
      const moves = shorten(level, result.moves, sweep);
      console.log(`${level.id} [${mode}]: solved in ${moves.length} moves (${effort})`);
      console.log(moves.map((m) => `${m.block}>${m.x},${m.y}`).join(' '));
      if (values.save) {
        const saved = loadSolutions(level.id);
        const old = saved[mode];
        // Keep a saved line that still works and is no longer than this one.
        if (!old || old.length > moves.length || !replay(level, old, sweep).won) {
          saveSolutions(level.id, { ...saved, [mode]: moves });
        }
      }
    }
    if (result.status !== 'solved') process.exitCode = 1;
  }
}
