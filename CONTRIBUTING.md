# Contributing

Bug reports and ideas are welcome: [open an issue](https://github.com/tomoconnor/sodthis.app/issues).

Only collaborators can open pull requests. To become one, open an issue saying what you would like to work on, and you may be added. You are also free to fork the project under its licence.

The rest of this page is for collaborators.

## Before you send a change

Run `npm run check`. It must pass. `npm run format` fixes most lint complaints.

- Never weaken a test to make it pass. If a test is wrong, say why.
- Saved solutions and replays must still win. If you meant to change how a game plays, say so and record them again.
- Try it on a phone, or at phone size. The tests do not cover drawing.
- Read the game's `CLAUDE.md` and `PLAN.md`. They record what playtesting settled.

## House rules

- No ads, purchases, accounts, analytics, cookies, external fonts or third-party requests.
- Do not copy an advertised game's name, logo, characters, art or level layouts, and do not name or make claims about advertisers.
- Keep screenshots of ads in `reference/<slug>/`, which git ignores. Never commit them.
- Art and sound are made in code. If you add anything made by someone else, say where it came from and check that its licence works with AGPL-3.0.

## Adding a game

1. Create `games/<slug>/` with a package called `@sodthis/<slug>`, `"license": "AGPL-3.0-only"`, and the same scripts as the others.
2. Use `gameConfig('<slug>')` from `vite.shared.ts`, and extend `tsconfig.base.json`.
3. Title the page `<Game> | Sod This`, and show `siteLinks()` from `@sodthis/links`.
4. Save with `SaveSlot` from `@sodthis/save`, which uses the key `sodthis:<slug>:save`.
5. Start it from `src/boot.ts`, as the others do, so that it gets the loading screen.
6. Add it to `site/games.json`, with an icon in `site/icons/<slug>.svg`. In `site/public/` it needs `pictures/<slug>.webp` (900 x 600), `share/<slug>.jpg` (1200 x 630) and `icons/<slug>.png` (180 x 180). Use real pictures of the game. The site's tests check most of this.

By contributing, you agree to license your work under AGPL-3.0-only.
