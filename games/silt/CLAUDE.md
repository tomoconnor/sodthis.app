# Silt

Mobile-first falling-sand and sliding-block puzzle. Part of the Sod This collection. TypeScript (strict), Vite, Canvas 2D, Vitest. No game engine and no runtime dependencies: keep it that way. README.md covers the level format and solver options; PLAN.md records rule decisions and why.

## Commands

```
npm run phone        # dev server, reachable from a phone on the same Wi-Fi
npm test             # all tests, including every saved solution and the tick benchmark
npx vitest run tests/drag.test.ts   # one file
npm run typecheck    # also checks src/sim without DOM types
npm run build        # typecheck, then dist/
npm run levels       # replay saved solutions and rate difficulty
npm run solve -- 09-keystone.json --save
```

Tests, type check and build must pass before each commit. Never weaken a test to make it pass.

## Rules for the code

- `src/sim` is pure and deterministic: no DOM, `Date`, `performance` or `Math.random`. Use the sim's seeded PRNG.
- Render, input and audio only read the sim or call its methods. Particles and other effects must never affect game state; they hear about events through `SimListener`.
- A settled sim must not advance its tick or PRNG, so that waiting never changes an outcome.
- New mutable sim state has to go into `snapshot`, `restore` and `hash`, or undo, replays and the solver break quietly.
- Drag positions are integers (1/1024 cell). Every accepted step in `drag.ts` must end strictly closer to the target; that is what stops jitter and guarantees it finishes.
- `tools/` imports the real sim. Do not reimplement rules there.

## Things that are easy to break

- **Any change to sand movement, draining, PRNG use or the feel constants invalidates `solutions/`.** Run `npm run levels`, then re-solve what fails with `--save`.
- The whole bottom row drains together every `DRAIN_INTERVAL` ticks. Random per-column draining looks similar but strands stray grains and makes levels tedious.
- Capacities add up to exactly the sand on the board. Collecting every grain ("exact") is the default by the owner's choice; "sweep" is an opt-in setting. Popping blocks early was rejected.
- Never report a solver `limit` result as unsolvable. Only `exhausted` means that.
- No iPhone browser supports vibration. `vibrate` failing silently there is expected, not a bug.
- Audio can only start from a user gesture, and on iOS that means the finger lifting.

## Levels

- Forty levels, ten per tier, numbered by file name and grouped by `tier`. A test enforces this.
- Each needs `exact` and `sweep` solutions in `solutions/<id>.json`.
- Progress is saved by level `id`, so renaming an id loses that level's tick.
- Move count is a poor measure of difficulty. Use the "plans N ahead" and "casual wins" ratings, after solving with `--move-cost 4` and `8` as well: a better route can turn a hard-looking level into an easy one.
- Blocks as wide as their tray empty it cleanly; narrower ones mix colours and leave strays.

## Other

- `reference/silt/`, at the top of the repo, holds screenshots of another company's game, for understanding the rules only. Do not commit it or copy its name, art or layouts.
- No timers, lives, ads, purchases, accounts or analytics.
