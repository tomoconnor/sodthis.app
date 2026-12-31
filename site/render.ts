import { readFileSync } from 'node:fs';
import { SOURCE_URL } from '../packages/links/src/index.ts';
import games from './games.json' with { type: 'json' };

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Fills in the homepage from games.json. The page needs no script of its own. */
export function render(html: string): string {
  const items = games.map(({ slug, title, blurb, paper, ink }) => {
    const icon = readFileSync(new URL(`./icons/${slug}.svg`, import.meta.url), 'utf8').trim();
    return `<li class="${slug}"><a href="/${slug}/" style="--paper: ${paper}; --ink: ${ink}">${icon}<div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(blurb)}</p></div></a></li>`;
  });
  return html.replace('<!-- games -->', items.join('\n        ')).replace('<!-- source -->', SOURCE_URL);
}
