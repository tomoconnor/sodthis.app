/** Runs a script in one workspace: `npm run dev silt` starts the dev server for games/silt. `site` is the homepage. */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const [script, slug, ...rest] = process.argv.slice(2);
const root = new URL('../', import.meta.url);
const games = readdirSync(new URL('games/', root)).filter((s) => existsSync(new URL(`games/${s}/package.json`, root)));
const slugs = script === 'dev' ? [...games, 'site'] : games;
if (!slugs.includes(slug)) {
  console.error(`Usage: npm run ${script} <slug>, where <slug> is one of: ${slugs.join(', ')}`);
  process.exit(1);
}
const args = ['run', script, '-w', `@sodthis/${slug}`, ...(rest.length ? ['--', ...rest] : [])];
process.exit(spawnSync('npm', args, { cwd: root, stdio: 'inherit' }).status ?? 1);
