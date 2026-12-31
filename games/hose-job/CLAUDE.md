# Hose Job

Mobile-first browser puzzle: bounce balls to break the right door, so water runs onto whatever is burning. TypeScript (strict), Vite, Canvas 2D, Vitest, no runtime dependencies. Part of the open-source collection Sod This.

`README.md` covers running, the level format and the solver. `PLAN.md` records the rules that had to be guessed, what changed after playtesting, and how the sim works. Read it before touching `src/sim`, and add to it when a rule changes.

## Commands

```
npm run check      # type check, all tests, build: run before every commit
npx vitest run tests/water.test.ts
npm run levels     # replays saved solutions, shows how many aims in a row win
npm run solve -- <id> [--save]
npm run bench      # run it alone, or the timing is wrong
npm run phone      # port 5199; often already running for playtesting, so reuse it and don't kill it
```

## Sim rules

- `src/sim` must stay deterministic: no DOM, `Date`, `Math.random` or trig. It compiles without DOM types (`tsconfig.sim.json`). Aim is an integer, and velocities are quantised so every browser gets the same result.
- Render, input and audio only read the sim or call its methods. Particles and steam may use `Math.random`, but must never affect the sim.
- New mutable state in `Sim` or `Water` must go into `snapshot`, `restore` and `hash`, or undo and replays break without any error.
- Water is conserved exactly: remaining + drained + used = starting volume, in integers.
- `tests/rules.test.ts` pins a state hash. If it changes by accident, that is a bug. Update it only for a deliberate rule change, then run `npm run levels`, because saved solutions may no longer win.
- Target: under 4 ms per tick with 200 balls and flowing water. It is about 0.2 ms now.

## Levels

- A new level needs JSON in `src/levels`, an entry in `src/levels/index.ts`, a solution in `solutions/<id>.json`, and its own `fire.look` in `src/render/burning.ts`.
- Introduce at most one new brick kind or pickup per level. Level 1 has only numbered bricks and doors.
- Every shot in a saved solution needs at least 11 winning aims in a row and must still win 5 steps either side. If a level has a pickup, its solution must fail without it.
- A solvable level can still be too hard. The first version of level 10 passed every check but needed four accurate shots out of five, and playtesting rejected it. As a guide, random aiming should win roughly 12% of games or more. Fewer required shots and wider aim ranges help most.
- Keep what is on fire silly, with no people or animals in danger.
- The solver's "limit reached" never means unsolvable. Only "exhausted" does, and even that ignores early recalls.

## Feel, settled by playtesting

- Touch steers by sliding sideways, relative to the last aim. Don't make it point at the thumb: that was hard to aim. A mouse points directly.
- Water falls onto and pools over the burning thing. It must not flow around it.
- Ball speed is right as it is, and so is losing on the obvious first shot in level 1.

## Constraints

- No ads, purchases, accounts, analytics, timers or network requests.
- `reference/hose-job/`, at the top of the repo, holds someone else's screenshot. It is git-ignored: never commit it, or copy its name, logo, art or layout. Don't name or make claims about any advertiser.
- All art and sound is original and made in code; there are no asset files.
- Doors, bricks and pickups must differ by shape or pattern, not just colour. New effects must respect `Renderer.calm` (reduced motion).
- The game must still work when `localStorage` or audio is unavailable.
- Don't weaken a test to make it pass. If a design change makes one wrong, say so.
- Commits are signed through 1Password. If signing fails, retry once it is unlocked; don't bypass it.
