# Hedge Fund

Mobile-first browser game: slide a cannon, multiply bankers through gates, cut hedges, stop the gnome horde. Part of the Sod This collection.
Strict TypeScript, Vite, Vitest. `README.md` covers layout, level format and balancing; `PLAN.md` has the rules.

## Commands

- `npm run check`: type check, all tests, build. Must pass before every commit. The tests alone take about two minutes.
- `npx vitest run tests/gates.test.ts`: one test file, while working.
- `npm run balance -- 6 9`: try some levels with every bot. Prints only.
- `npm run balance`: all levels, 3 to 4 minutes. Rewrites `BALANCE.md` and `tests/replays/`. Run it alone, not beside the tests.
- `npm run bench`: one sim tick with 6,000 agents. Target under 6 ms; it was 1.9 ms on the development Mac.
- `npm run phone`: serves on port 5188 for a phone. It is often already running, so check before starting another.

## Rules

- Three.js is the only runtime dependency. No downloaded assets: models, textures and sounds are made in code.
- No ads, purchases, accounts, analytics or hidden difficulty changes. Endless rounds depend only on seed and round.
- `reference/hedge-fund/`, at the top of the repo, is git-ignored and only for understanding the genre. Never copy its name, logo, characters or art.
- `src/sim` is deterministic: no DOM, Three.js, `Date` or `Math.random`, and only `+ - * /` and `Math.sqrt` on
  floats, so that every JS engine gives the same hash. `tsconfig.sim.json` compiles it without DOM types.
- Render, audio, input and HUD read the sim. The player's only effect on it is `sim.aim(x)`.
- Soldier totals are exact integers. Every change in strength goes through the ledger in `sim.ts`. The loader
  rejects levels whose totals could pass `Number.MAX_SAFE_INTEGER`; it multiplies every gate on the field together.
- Do not weaken a test to make it pass. If a target is missed or a requirement is wrong, say so.

## Levels and difficulty

- Difficulty is judged by the `novices` bots, which must win every level. `search` and `clumsy` already know the
  answer, so their wins prove nothing. Levels 6 to 8 once passed them and were impossible for a real player.
- From level 4 on, holding the centre must lose.
- `hint` gives the answer, so it appears only after a loss. `intro` appears before play and must not say where to go:
  a player complained that the level text gave too much away.
- Level `id` is the save key and the replay file name. Do not change one that has shipped.
- After changing a level or anything in `src/sim`, run `npm run balance`, then the tests.
- Adding a level also means updating the count in `tests/levels.test.ts` and adding it to the `novices-*`,
  `centre-*` and `replays-*` tests, which are split into files so that they run in parallel.
- Always balance at the full agent cap. With fewer agents the results can reverse.

## Checking changes

Tests do not cover rendering or the HUD. After changing either, look at it in a browser at phone size (390 × 760),
including level 26 (widest field), level 27 (longest) and level 30 (largest numbers).
