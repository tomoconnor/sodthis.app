# Sod This

Monorepo for https://sodthis.app: playable versions of the games in mobile ads. npm workspaces, strict TypeScript, Vite, Vitest, Biome. Each game has its own `CLAUDE.md`; read it before changing that game.

## Commands

```
npm run dev <slug>                # silt, hedge-fund, hose-job, bulldosh, sting-operation, farminal or site
npm run phone <slug>              # for a phone; often already running, so reuse it and do not stop it
npm run check                     # lint, type check, tests, build: see below for when
npm test -w @sodthis/<slug>       # one game
npm run build && npm run preview  # the whole site, on port 4173
```

Before a commit, run `npm run lint`, and the type check, tests and build of each workspace you changed. Run the full `npm run check` when `packages/`, dependencies or shared build config changed, and before merging to `main` or deploying (`npm run deploy` does it for you).

Hedge Fund's tests use every core for about two minutes. Do not run other suites beside them: tests with time limits will fail.

## Rules

- **Sim results must not change by accident.** `packages/sim-core` feeds four games' replays and hashes, and its tests pin exact values.
- Extract shared code only when at least two games behave the same. Silt keeps its own random numbers and hash, because its hash works differently.
- Silt is on Vite 7 and Vitest 3; everything else is on Vite 8 and Vitest 4. Keep `vite.shared.ts` a plain object that suits both, and import it with its `.ts` extension.
- Names: packages `@sodthis/<slug>`, titles `<Game> | Sod This`, URLs `/<slug>/`, storage `sodthis:<slug>:<key>`.
- `SaveSlot` copies a save from before the monorepo once. Never let it overwrite the new key.
- Each game's page starts `src/boot.ts`, which loads `main.ts` behind the shared loading screen. Import CSS from `main.ts`, not the page, or the page stays white until it arrives. Titles, colours and loading text come from `site/games.json`.
- `scripts/build.js` writes `_headers` with a strict security policy. Anything loaded from elsewhere, or an inline script, will fail on the live site but not in `npm run dev`. Never add long caching there: it also applies to 404s, and once broke games for good after a deploy.
- Every page links to the homepage and the source code. No analytics, cookies, external fonts or third-party requests.
- `reference/` holds screenshots of other people's ads. It is git-ignored: never commit it or copy from it.
- Licence: AGPL-3.0-only, in every `package.json`. Check the licence of anything you add.
- Commits are signed through 1Password. If signing fails, ask the owner to unlock it; do not turn it off.
- Histories were imported with git filter-repo, so commit hashes from before the monorepo no longer exist.
