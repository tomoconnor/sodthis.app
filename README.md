# Sod This

Saw the ad. Installed the app. Wrong bloody game. Sod this.

**[sodthis.app](https://sodthis.app)** is a free, open-source collection of playable versions of the games shown in mobile ads. They run in the browser and are made for phones. No ads, accounts, purchases, cookies or tracking.

| Game                                     | What you do                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| [Silt](games/silt)                       | Slide blocks under falling sand of their own colour.                        |
| [Hedge Fund](games/hedge-fund)           | Multiply your bankers, cut the hedges, stop the gnomes.                     |
| [Hose Job](games/hose-job)               | Bounce balls to break the right door and let the water out onto the fire.   |
| [Bulldosh](games/bulldosh)               | Push gems into a pit with a bulldozer, and spend the money on a bigger one. |
| [Sting Operation](games/sting-operation) | Defend the last cake in a wrecked bakery from wasps.                        |
| [Farminal](games/farminal)               | A relaxing farming game.                                                    |

## Running

Needs Node 22.12 or later (22, 24 or 26).

```
npm install
npm run dev silt        # one game; or hedge-fund, hose-job, bulldosh, sting-operation, farminal, or site for the homepage
npm run phone silt      # the same, reachable from a phone on your Wi-Fi: open the "Network" address
npm run build           # everything, into dist/
npm run preview         # serves dist/ at http://localhost:4173
npm run check           # lint, type check, tests and build
```

The tests take two to three minutes, nearly all of it Hedge Fund's bots. For one game: `npm test -w @sodthis/silt`.

`dist/` is a static site: the homepage at `/` and each game at `/<slug>/`. It has to be served from the root of a domain.

## Putting it online

The site runs on Cloudflare Workers as plain files, with no server code. `wrangler.jsonc` has the settings, and the build writes the `404.html` and `_headers` that go with them.

```
wrangler login          # once
npm run deploy          # every check, then puts dist/ live
wrangler dev            # or try dist/ locally first, with the live headers
```

The first deploy goes to a `workers.dev` address. To use the real one, uncomment `routes` in `wrangler.jsonc` and deploy again; the domain has to be in the same Cloudflare account.

Leave Cloudflare's Web Analytics off. The site promises no tracking, and the headers block its script anyway.

## Layout

| Folder              | What is in it                                         |
| ------------------- | ----------------------------------------------------- |
| `games/<slug>`      | One game each, with its own README or plan            |
| `packages/sim-core` | Seeded random numbers and state hashing               |
| `packages/save`     | Saved progress in `localStorage`                      |
| `packages/links`    | The home and source links every game shows            |
| `packages/loader`   | The loading screen and page details every game shares |
| `site`              | The homepage, built from `site/games.json`            |
| `scripts`           | Build, preview and dev commands                       |

Found a bug, or want to help? Open an issue. [CONTRIBUTING.md](CONTRIBUTING.md) says how to become a collaborator, and how to add a game.

## Licence

Copyright (C) 2026 Sod This.

The code is free software under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`). If you run a changed version on a website, you must offer its visitors your source code.

The licence does not cover the Sod This name or logo. If you publish your own version, please call it something else.

Hedge Fund, Bulldosh and Sting Operation include [three.js](https://threejs.org), under the MIT licence. The build writes its notice to `dist/THIRD-PARTY-NOTICES.txt`.
