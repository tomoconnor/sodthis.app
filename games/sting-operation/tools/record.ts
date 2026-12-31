/** Records the adaptive bot winning every level, for tests/replay*.test.ts. Run it again only if you meant to change how the game plays. */
import { writeFileSync } from 'node:fs';
import { LEVELS } from '../src/content';
import { adaptive, play } from './bots';

for (const level of LEVELS) {
  const { won, left, hash, recording } = play(level, adaptive());
  if (!won) {
    console.log(`${level.id}: THE BOT LOST, so there is nothing worth recording.`);
    process.exitCode = 1;
    continue;
  }
  writeFileSync(`tests/fixtures/${level.id}.json`, `${JSON.stringify({ left, hash, recording })}\n`);
  console.log(`${level.id}: ${left} slices left, ${recording.length} commands, ${hash}`);
}
