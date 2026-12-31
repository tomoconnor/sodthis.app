# Bulldosh

Mobile-first browser game: drive a bulldozer, push gems into a pit, buy upgrades and new areas. TypeScript (strict), Vite, Vitest. Three.js is the only runtime dependency: keep it that way. Part of the Sod This collection. PLAN.md records the rules, which of them were guesses, and what changed after playtests.

## Status

Complete: five areas, an ending, bots, sound and saving. The owner has played it: steering, graphics, spill and sound are all approved, but it dragged because upgrades took too long to earn. Prices were cut and every area given a pit. Still to ask them: does it drag now, is it too short, and is the first wider blade a treat (they said "kinda" when it was 12 wide; it is now 14)?

## Commands

```
npm run phone      # dev server for a phone on the same Wi-Fi, port 5211; add ?debug to the URL for fps, load and window.sim
npm run check      # type check, tests and build: all must pass before a commit
npx vitest run tests/gems.test.ts   # one file
npm run typecheck  # also checks src/sim without DOM types
npm run balance    # three bots play the whole game; prints purchase times
npm run bench      # tick time with 50,000 gems; target is under 5 ms at p99
```

Vite refuses to start a second dev server for this project. The owner's phone server is often running: do not stop it.

Commits are signed through 1Password. If signing fails, ask the owner to unlock it; do not turn signing off. Never weaken a test to make it pass. If a target is missed, say so.

## Rules for the code

- `src/sim` is deterministic: no DOM, Three.js, `Date`, `performance` or `Math.random`. Use the seeded `Rng`.
- **No `sin`, `cos`, `atan2`, `hypot`, `pow` or `**` on game values in `src/sim`.** Browsers may round them differently. Use `+ - * /` and `Math.sqrt`; heading is a unit vector.
- Render, input and audio only read the sim or call `step`. The renderer learns what moved from `field.log`, which is cosmetic, capped, and never read by the sim.
- New mutable sim state must go into `snapshot`, `restore` and `hash`.
- Gems are whole-number counts per type per cell. Move them only through `Field.move`, so that remaining + sold always equals the start. If gems do not fit, the move is undone and the dozer stops; never delete any.
- `tools/` and tests use the real sim. Do not reimplement rules there.
- The random numbers and state hash come from `@sodthis/sim-core`, shared with Hedge Fund and Hose Job. `src/sim/rng.ts` adds the draws this game needs.

## How pushing works (`src/sim/blade.ts`)

- Each tick is split so that no part of the dozer moves more than half a cell. Cells under the blade are emptied forward over the heap, then into any low spot in it, then off the front corners as spill.
- `heapShape` is the height at which a pushed heap stands without sliding. Everything added to the heap must respect it, measured at the middle of the destination cell. Break this and loads leak away, worst on slanted headings.
- Turning drags the heap round (`dragHeap`, `TURN_GRIP`).
- Against walls the dozer is a circle, so walls never stop it turning. Its radius grows with blade width.
- Ground beyond every blade's reach slopes inwards by 2 gems per cell. At 1, a layer of gems can rest on it.

## Feel: settled by playtest, do not undo

- The dozer always drives towards the stick. It backs up, blade lifted, only when jammed. Reversing on pull-back felt odd and dropped the whole load.
- It must feel quick, loaded or not. Slowdown under load is small on purpose.
- An upgrade must clearly earn more and never make the dozer slower. A wider blade therefore needs more engine power too.
- Spill rolls off the front corners, never beside the tracks.
- `tests/feel.test.ts` guards speed and the wider blade; `tests/gems.test.ts` guards loads through turns and in every direction. The scripted driver is not a person: passing does not mean it feels good. Check turnarounds with a load, not only 90 degree turns.

Known flaw: the first blade carries roughly 15 to 30% less on a slant than straight along the grid.

## Content (`src/content`)

- Levels are JSON. The map uses `#` and `.`, each `tile` cells wide; every other position is in cells.
- The loader rejects maps where a dozer cannot fit, gems could be stranded, or gems in reach are worth less than 1.25 times everything on sale. Fix the level, not the check.
- Heaps must not touch the pit, or gems sell themselves before play starts.
- A new gem type needs its own shape as well as a colour. Shapes are drawn in `src/render/gems.ts`.
- **Do not make it a grind.** The owner's complaint was waiting for upgrades, so prefer short over long: the brief's 30 to 45 minutes comes second. Every area has its own open pit. Run `npm run balance` after any change; `tests/balance.test.ts` holds the targets.
- `tests/fixtures/slice.json` is the test map whose feel the owner approved. The feel tests use it, so leave it alone.
- Gates can run across the map or up it, so models must not assume which.
- Changing the level or the feel constants changes state hashes and breaks old snapshots. Players with a save are told, and start again. Raise `SNAPSHOT_VERSION` if the snapshot's fields change.

## Other

- `reference/bulldosh/`, at the top of the repo, is a screenshot of someone else's ad, for understanding the rules only. Do not commit it, copy its name, art, characters or layout, or name or make claims about any advertiser.
- No offline earnings, prestige, timers, ads, purchases, accounts or analytics.
- Bot times are not human times. Say so wherever they are reported.
