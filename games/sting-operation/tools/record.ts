/** Records the adaptive bot winning, for tests/replay.test.ts. Run it again only if you meant to change how the game plays. */
import { writeFileSync } from 'node:fs';
import { LEVEL } from '../src/content';
import { adaptive, play } from './bots';

const { won, left, hash, recording } = play(LEVEL, adaptive());
if (!won) throw new Error('The bot lost, so there is nothing worth recording.');
writeFileSync(`tests/fixtures/${LEVEL.id}.json`, `${JSON.stringify({ left, hash, recording })}\n`);
console.log(`${LEVEL.id}: ${left} slices left, ${recording.length} commands, ${hash}`);
