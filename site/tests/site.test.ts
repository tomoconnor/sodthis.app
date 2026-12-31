import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOURCE_URL } from '../../packages/links/src';
import { gamePage } from '../../packages/loader/src/plugin';
import games from '../games.json';
import { render } from '../render';

const root = new URL('../../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');

it('lists every game in games/, and no others', () => {
  expect(games.map((g) => g.slug).sort()).toEqual(
    readdirSync(new URL('games/', root))
      .filter((f) => f[0] !== '.')
      .sort(),
  );
});

describe.each(games)('$title', ({ slug, title }) => {
  it('uses the shared naming', () => {
    const pkg = JSON.parse(read(`games/${slug}/package.json`));
    expect(pkg.name).toBe(`@sodthis/${slug}`);
    expect(pkg.license).toBe('AGPL-3.0-only');
    expect(read(`games/${slug}/index.html`)).toContain(`<title>${title} | Sod This</title>`);
    expect(read(`games/${slug}/vite.config.ts`)).toContain(`gameConfig('${slug}')`);
  });

  it('has its pictures, and starts behind the loading screen', () => {
    for (const file of [`pictures/${slug}.webp`, `share/${slug}.jpg`, `icons/${slug}.png`])
      expect(existsSync(new URL(`site/public/${file}`, root)), file).toBe(true);
    expect(read(`games/${slug}/index.html`)).toContain('src="/src/boot.ts"');
    const page = gamePage(slug).transformIndexHtml.handler(read(`games/${slug}/index.html`));
    expect(page).toContain('id="loading"');
    expect(page).toContain(`https://sodthis.app/share/${slug}.jpg`);
  });

  it('is linked from the homepage', () => {
    expect(render(read('site/index.html'))).toContain(`href="/${slug}/"`);
  });
});

it('links to the source and loads nothing from elsewhere', () => {
  const html = render(read('site/index.html'));
  // The canonical address is only a label: browsers do not load it.
  const loaded = html.replace(/<link rel="canonical"[^>]*>/, '');
  const external = [...loaded.matchAll(/(?:src|href)="(https?:[^"]*)"/g)].map((m) => m[1]);
  expect(external).toEqual([SOURCE_URL]);
  expect(html).not.toContain('<script');
});
