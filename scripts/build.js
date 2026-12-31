/** Builds the homepage and every game, then puts them together in dist/, ready for any static host. */
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const games = JSON.parse(readFileSync(`${root}site/games.json`, 'utf8'));
const dist = `${root}dist`;

const build = (folder) =>
  new Promise((resolve, reject) => {
    const child = spawn('npm', ['run', 'build', '-w', folder], { cwd: root, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${folder} failed to build`))));
  });
await Promise.all(['site', ...games.map((g) => `games/${g.slug}`)].map(build));

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(`${root}site/dist`, dist, { recursive: true });
for (const { slug } of games) cpSync(`${root}games/${slug}/dist`, `${dist}/${slug}`, { recursive: true });
cpSync(`${root}LICENSE`, `${dist}/LICENSE.txt`);
writeFileSync(`${dist}/THIRD-PARTY-NOTICES.txt`, notices());
writeFileSync(`${dist}/_headers`, headers());

/** The licence of every package that ends up in a built game. */
function notices() {
  const used = new Map();
  const visit = (name, from) => {
    if (used.has(name)) return;
    const folder = [`${from}/node_modules/${name}`, `${root}node_modules/${name}`].find((f) => existsSync(f));
    if (!folder) throw new Error(`${name} is not installed`);
    const pkg = JSON.parse(readFileSync(`${folder}/package.json`, 'utf8'));
    // Our own packages are covered by the main licence, but may bring in others.
    used.set(name, name.startsWith('@sodthis/') ? null : { pkg, text: readFileSync(`${folder}/LICENSE`, 'utf8') });
    for (const dependency of Object.keys(pkg.dependencies ?? {})) visit(dependency, folder);
  };
  for (const { slug } of games) {
    const folder = `${root}games/${slug}`;
    const { dependencies } = JSON.parse(readFileSync(`${folder}/package.json`, 'utf8'));
    for (const name of Object.keys(dependencies ?? {})) visit(name, folder);
  }
  const parts = [...used.values()]
    .filter(Boolean)
    .map(({ pkg, text }) => `${pkg.name} ${pkg.version}\n\n${text.trim()}\n`);
  return `Sod This includes the following third-party software.\n\n${parts.join('\n----\n\n')}`;
}

/** Cloudflare Pages reads this file; other hosts ignore it. A rule may hold only one *, so each game needs its own. */
function headers() {
  // Everything the pages use is in dist/, so let the browser refuse anything else.
  const policy = [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
  const all = `/*\n  Content-Security-Policy: ${policy}\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n`;
  // Vite puts a hash of the contents in these names, so they never change.
  const forever = ['', ...games.map((g) => `/${g.slug}`)].map(
    (at) => `${at}/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
  );
  return [all, ...forever].join('\n');
}
