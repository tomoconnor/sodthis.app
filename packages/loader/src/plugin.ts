import { readFileSync } from 'node:fs';

interface Game {
  readonly slug: string;
  readonly title: string;
  readonly blurb: string;
  readonly loading: string;
  readonly paper: string;
  readonly ink: string;
  readonly accent: string;
}

const site = new URL('../../../site/', import.meta.url);
const ORIGIN = 'https://sodthis.app';
const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Inline, so that it shows before anything else has downloaded. */
const style = ({ paper, ink, accent }: Game): string => `
      html { background: ${paper}; }
      #loading {
        position: fixed; inset: 0; z-index: 99; display: grid; place-content: center; justify-items: center; gap: 18px;
        padding: 30px; background: ${paper}; color: ${ink}; text-align: center;
        font: 700 16px / 1.3 ui-rounded, "SF Pro Rounded", system-ui, sans-serif;
      }
      /* Fades in, so that a quick start does not flash words nobody can read. */
      #loading > * { animation: loading-in 0.2s 0.15s backwards; }
      #loading b { font-size: 40px; }
      #loading i { width: 180px; height: 14px; border-radius: 7px; overflow: hidden; background: color-mix(in srgb, ${ink} 18%, transparent); }
      /* Moves by transform alone, so that it keeps going while the game is busy starting. */
      #loading i::before {
        content: ""; display: block; width: 40%; height: 100%; border-radius: 7px; background: ${accent};
        animation: loading-push 1.1s ease-in-out infinite alternate;
      }
      /* Appears by itself after a while, in case the script that would report a failure never arrives. */
      #loading a {
        padding: 12px 26px; border-radius: 14px; background: ${accent}; color: #14181c; text-decoration: none;
        animation: loading-in 0.2s 12s backwards;
      }
      #loading.failed a { animation: none; }
      #loading.failed i { display: none; }
      @keyframes loading-in { from { opacity: 0; visibility: hidden; } }
      @keyframes loading-push { to { transform: translateX(150%); } }
      @keyframes loading-fade { to { opacity: 0.4; } }
      @media (prefers-reduced-motion: reduce) {
        #loading i::before { width: 100%; animation: loading-fade 1.4s ease-in-out infinite alternate; }
      }
    `;

/** Fills in the parts of a game's page that all of them share, from its entry in site/games.json. */
export function gamePage(slug: string) {
  const handler = (html: string): string => {
    const games: Game[] = JSON.parse(readFileSync(new URL('games.json', site), 'utf8'));
    const game = games.find((g) => g.slug === slug);
    if (!game) throw new Error(`${slug} is not in site/games.json`);
    const icon = readFileSync(new URL(`icons/${slug}.svg`, site), 'utf8').trim();
    const title = escapeHtml(game.title);
    const blurb = escapeHtml(game.blurb);
    const head = `<meta name="description" content="${blurb}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title} | Sod This" />
    <meta property="og:description" content="${blurb}" />
    <meta property="og:url" content="${ORIGIN}/${slug}/" />
    <meta property="og:image" content="${ORIGIN}/share/${slug}.jpg" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="canonical" href="${ORIGIN}/${slug}/" />
    <link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}" />
    <link rel="apple-touch-icon" href="/icons/${slug}.png" />
    <style>${style(game)}</style>
  </head>`;
    const body = `<div id="loading" role="status">
      <b>${title}</b>
      <i></i>
      <span>${escapeHtml(game.loading)}</span>
      <a href="">Try again</a>
      <noscript>This game needs JavaScript.</noscript>
    </div>
  </body>`;
    // Functions, because a plain replacement would treat any $ as special.
    return html.replace('</head>', () => head).replace('</body>', () => body);
  };
  return { name: 'sodthis-game-page', transformIndexHtml: { order: 'post' as const, handler } };
}
