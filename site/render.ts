import { readFileSync } from 'node:fs';
import { SOURCE_URL } from '../packages/links/src/index.ts';
import games from './games.json' with { type: 'json' };

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Fills in the homepage from games.json. The page needs no script of its own. */
export function render(html: string): string {
  const items = games.map(({ slug, title, blurb, picture, paper, ink, accent }, i) => {
    const icon = readFileSync(new URL(`./icons/${slug}.svg`, import.meta.url), 'utf8').trim();
    // The first is always on screen, so it should not wait.
    const wait = i === 0 ? 'fetchpriority="high"' : 'loading="lazy"';
    return `<li><a href="/${slug}/" style="--paper: ${paper}; --ink: ${ink}; --accent: ${accent}">
          <img src="/pictures/${slug}.webp" alt="${escapeHtml(picture)}" width="900" height="600" ${wait} />
          <div class="about">${icon}<h2>${escapeHtml(title)}</h2><span class="play" aria-hidden="true">Play</span><p>${escapeHtml(blurb)}</p></div>
        </a></li>`;
  });
  return html.replace('<!-- games -->', items.join('\n        ')).replace('<!-- source -->', SOURCE_URL);
}
